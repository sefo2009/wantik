import {
  BadGatewayException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { CryptoService } from '../crypto/crypto.service';
import type { CreateServerDto, UpdateServerDto } from './dto/servers.dto';
import { RouterosService } from './routeros.service';
import type { RouterProbe } from './routeros.service';

export interface ServerView {
  id: string;
  name: string;
  description: string | null;
  deviceCount: number;
  ipAddress: string | null;
  winboxPort: number;
  apiMode: string;
  apiPort: number | null;
  apiUsername: string | null;
  hasCredentials: boolean;
  routerosVersion: string | null;
  boardName: string | null;
  routerIdentity: string | null;
  createdAt: string;
}

interface ServerRow {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  device_count?: string | number;
  ip_address: string | null;
  winbox_port: number;
  api_mode: string;
  api_port: number | null;
  routeros_version: string | null;
  board_name: string | null;
  router_identity: string | null;
  api_username: string | null;
  has_credentials: boolean;
}

const COLS = `
  s.id, s.name, s.description, s.created_at, host(s.ip_address) AS ip_address, s.winbox_port,
  s.api_mode, s.api_port, s.routeros_version, s.board_name, s.router_identity,
  c.username AS api_username, (c.server_id IS NOT NULL) AS has_credentials`;

const FROM = `FROM servers s LEFT JOIN server_credentials c ON c.server_id = s.id`;

function toView(r: ServerRow): ServerView {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    deviceCount: Number(r.device_count ?? 0),
    ipAddress: r.ip_address,
    winboxPort: r.winbox_port,
    apiMode: r.api_mode,
    apiPort: r.api_port,
    apiUsername: r.api_username,
    hasCredentials: r.has_credentials,
    routerosVersion: r.routeros_version,
    boardName: r.board_name,
    routerIdentity: r.router_identity,
    createdAt: r.created_at,
  };
}

const notFound = () => new NotFoundException({ code: 'NOT_FOUND', message: 'Server not found.' });
const invalid = (code: string, message: string) => new UnprocessableEntityException({ code, message });

@Injectable()
export class ServersService {
  constructor(
    private readonly db: DataSource,
    private readonly audit: AuditService,
    private readonly crypto: CryptoService,
    private readonly router: RouterosService,
  ) {}

  async list(): Promise<ServerView[]> {
    const rows: ServerRow[] = await this.db.query(
      `SELECT ${COLS}, count(d.id) AS device_count
       ${FROM}
       LEFT JOIN devices d ON d.server_id = s.id AND d.deleted_at IS NULL
       WHERE s.deleted_at IS NULL
       GROUP BY s.id, c.server_id
       ORDER BY lower(s.name)`,
    );
    return rows.map(toView);
  }

  private async row(id: string): Promise<ServerRow | null> {
    const rows: ServerRow[] = await this.db.query(
      `SELECT ${COLS} ${FROM} WHERE s.id = $1 AND s.deleted_at IS NULL`,
      [id],
    );
    return rows[0] ?? null;
  }

  async create(dto: CreateServerDto, actorId: string | null, ip: string | null): Promise<ServerView> {
    const mode = dto.apiMode ?? 'none';
    const hasUser = !!dto.apiUsername;
    const hasPass = !!dto.apiPassword;
    if (hasUser !== hasPass) throw invalid('CREDENTIALS_INCOMPLETE', 'Provide both username and password.');
    if (mode === 'api' && (!dto.ipAddress || !hasUser)) {
      throw invalid('API_NEEDS_DETAILS', 'API access needs an IP address and credentials.');
    }
    const apiPort = dto.apiPort ?? (mode === 'api' ? 8728 : null);

    try {
      const id = await this.db.transaction(async (m) => {
        const rows: Array<{ id: string }> = await m.query(
          `INSERT INTO servers (name, description, ip_address, winbox_port, api_mode, api_port)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
          [dto.name.trim(), dto.description?.trim() || null, dto.ipAddress ?? null, dto.winboxPort ?? 8291, mode, apiPort],
        );
        if (hasUser && hasPass) {
          await m.query(
            `INSERT INTO server_credentials (server_id, username, password_enc) VALUES ($1, $2, $3)`,
            [rows[0].id, dto.apiUsername, this.crypto.encrypt(dto.apiPassword as string)],
          );
        }
        return rows[0].id;
      });
      await this.audit.log(actorId, 'server_created', 'server', id, ip, { name: dto.name.trim() });
      const created = await this.row(id);
      if (!created) throw notFound();
      return toView(created);
    } catch (e) {
      throw this.mapConflict(e);
    }
  }

  async update(id: string, dto: UpdateServerDto, actorId: string | null, ip: string | null): Promise<ServerView> {
    const existing = await this.row(id);
    if (!existing) throw notFound();

    const sets: string[] = [];
    const vals: unknown[] = [id];
    const set = (col: string, v: unknown) => {
      vals.push(v);
      sets.push(`${col} = $${vals.length}`);
    };
    if (dto.name !== undefined) set('name', dto.name.trim());
    if (dto.description !== undefined) set('description', dto.description?.trim() || null);
    if (dto.ipAddress !== undefined) set('ip_address', dto.ipAddress);
    if (dto.winboxPort !== undefined) set('winbox_port', dto.winboxPort);
    if (dto.apiMode !== undefined) set('api_mode', dto.apiMode);
    if (dto.apiPort !== undefined) set('api_port', dto.apiPort);

    const credsTouched = dto.apiUsername !== undefined || dto.apiPassword !== undefined;
    const newUser = dto.apiUsername ?? existing.api_username;
    const hasPassAfter = dto.apiPassword !== undefined || existing.has_credentials;
    if (credsTouched && (!newUser || !hasPassAfter)) {
      throw invalid('CREDENTIALS_INCOMPLETE', 'Provide both username and password.');
    }

    const mode = dto.apiMode ?? existing.api_mode;
    const ipAfter = dto.ipAddress !== undefined ? dto.ipAddress : existing.ip_address;
    const credsAfter = credsTouched ? true : existing.has_credentials;
    if (mode === 'api' && (!ipAfter || !credsAfter)) {
      throw invalid('API_NEEDS_DETAILS', 'API access needs an IP address and credentials.');
    }
    if (dto.apiMode === 'api' && dto.apiPort === undefined && existing.api_port === null) set('api_port', 8728);

    try {
      await this.db.transaction(async (m) => {
        if (sets.length > 0) {
          await m.query(`UPDATE servers SET ${sets.join(', ')}, updated_at = now() WHERE id = $1`, vals);
        }
        if (credsTouched && newUser) {
          if (dto.apiPassword !== undefined) {
            await m.query(
              `INSERT INTO server_credentials (server_id, username, password_enc) VALUES ($1, $2, $3)
               ON CONFLICT (server_id) DO UPDATE
               SET username = EXCLUDED.username, password_enc = EXCLUDED.password_enc, updated_at = now()`,
              [id, newUser, this.crypto.encrypt(dto.apiPassword)],
            );
          } else {
            await m.query(
              `UPDATE server_credentials SET username = $2, updated_at = now() WHERE server_id = $1`,
              [id, newUser],
            );
          }
        }
      });
    } catch (e) {
      throw this.mapConflict(e);
    }

    await this.audit.log(actorId, 'server_updated', 'server', id, ip, {
      fields: Object.keys(dto).filter((k) => (dto as Record<string, unknown>)[k] !== undefined && k !== 'apiPassword'),
      passwordChanged: dto.apiPassword !== undefined,
    });
    const updated = await this.row(id);
    if (!updated) throw notFound();
    return toView(updated);
  }

  async testConnection(id: string, actorId: string | null, ip: string | null): Promise<RouterProbe> {
    const rows: Array<{
      ip_address: string | null;
      api_mode: string;
      api_port: number | null;
      username: string | null;
      password_enc: string | null;
    }> = await this.db.query(
      `SELECT host(s.ip_address) AS ip_address, s.api_mode, s.api_port, c.username, c.password_enc
       FROM servers s LEFT JOIN server_credentials c ON c.server_id = s.id
       WHERE s.id = $1 AND s.deleted_at IS NULL`,
      [id],
    );
    const s = rows[0];
    if (!s) throw notFound();
    if (s.api_mode !== 'api' || !s.ip_address || !s.username || !s.password_enc) {
      throw invalid('API_NOT_CONFIGURED', 'Set the IP address, API mode and credentials first.');
    }

    let probe: RouterProbe;
    try {
      probe = await this.router.probe(s.ip_address, s.api_port ?? 8728, s.username, this.crypto.decrypt(s.password_enc));
    } catch (e) {
      const message = e instanceof Error ? e.message : '';
      const code = /cannot log in|invalid user|bad user|wrong password/i.test(message)
        ? 'ROUTER_AUTH_FAILED'
        : 'ROUTER_UNREACHABLE';
      await this.audit.log(actorId, 'server_test_failed', 'server', id, ip, { code });
      throw new BadGatewayException({ code, message: 'Could not connect to the router.' });
    }

    await this.db.query(
      `UPDATE servers SET routeros_version = $2, board_name = $3, router_identity = $4, updated_at = now() WHERE id = $1`,
      [id, probe.version, probe.boardName, probe.identity],
    );
    await this.audit.log(actorId, 'server_test_ok', 'server', id, ip);
    return probe;
  }

  async remove(id: string, actorId: string | null, ip: string | null): Promise<void> {
    const exists = await this.row(id);
    if (!exists) throw notFound();

    const used: Array<{ n: string }> = await this.db.query(
      `SELECT count(*) AS n FROM devices WHERE server_id = $1 AND deleted_at IS NULL`,
      [id],
    );
    if (Number(used[0].n) > 0) {
      throw new ConflictException({
        code: 'SERVER_HAS_DEVICES',
        message: 'Move or delete the devices of this server first.',
      });
    }

    await this.db.transaction(async (m) => {
      await m.query(`UPDATE device_groups SET deleted_at = now() WHERE server_id = $1 AND deleted_at IS NULL`, [id]);
      await m.query(`DELETE FROM server_credentials WHERE server_id = $1`, [id]);
      await m.query(`UPDATE servers SET deleted_at = now(), updated_at = now() WHERE id = $1`, [id]);
    });
    await this.audit.log(actorId, 'server_deleted', 'server', id, ip);
  }

  private mapConflict(e: unknown): unknown {
    const d = (e as { driverError?: { code?: string; constraint?: string } }).driverError;
    if (d?.code === '23505' && d.constraint === 'uq_servers_name') {
      return new ConflictException({ code: 'SERVER_NAME_TAKEN', message: 'Server name already exists.' });
    }
    return e;
  }
}