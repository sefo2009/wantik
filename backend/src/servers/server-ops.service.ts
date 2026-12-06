import { Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { isIPv4 } from 'net';
import { randomBytes } from 'crypto';
import { AuditService } from '../audit/audit.service';
import { CryptoService } from '../crypto/crypto.service';
import { CheckerService, mapLimit } from '../devices/checker.service';
import { RouterosService } from './routeros.service';

export type ServerStatus = 'online' | 'offline' | 'unchecked';
export type InstallState = 'none' | 'pending' | 'installed';

export interface ServerOverview {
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
  notifyEnabled: boolean;
  status: ServerStatus;
  lastCheckAt: string | null;
  installState: InstallState;
}

export interface InstallResult {
  username: string;
  script: string;
}

export interface CheckSummary {
  checked: number;
  online: number;
  offline: number;
}

interface OverviewRow {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  ip_address: string | null;
  winbox_port: number;
  api_mode: string;
  api_port: number | null;
  routeros_version: string | null;
  board_name: string | null;
  router_identity: string | null;
  notify_enabled: boolean;
  api_username: string | null;
  has_credentials: boolean;
  status: string | null;
  last_check_at: string | null;
  device_count: string;
}

interface CheckRow {
  id: string;
  ip: string;
  winbox_port: number;
  api_mode: string;
  api_port: number | null;
  username: string | null;
  password_enc: string | null;
}

const CHECK_SQL = `
  SELECT s.id, host(s.ip_address) AS ip, s.winbox_port, s.api_mode, s.api_port, c.username, c.password_enc
  FROM servers s
  LEFT JOIN server_credentials c ON c.server_id = s.id
  WHERE s.deleted_at IS NULL AND s.ip_address IS NOT NULL`;

const TICK_MS = 60_000;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

const randomPassword = (length = 20): string =>
  Array.from(randomBytes(length), (b) => ALPHABET[b % ALPHABET.length]).join('');

// Safe to run more than once: it creates the read-only user, or updates its password.
function buildScript(password: string, systemIp: string): string {
  return [
    ':if ([:len [/user group find name=wantik-ro]] = 0) do={ /user group add name=wantik-ro policy=read,api comment="WANTIK read-only" }',
    `:if ([:len [/user find name=wantik-ro]] = 0) do={ /user add name=wantik-ro group=wantik-ro password="${password}" address=${systemIp}/32 comment="WANTIK monitoring" } else={ /user set [find name=wantik-ro] group=wantik-ro password="${password}" address=${systemIp}/32 }`,
    '/ip service enable api',
  ].join('\n');
}

const notFound = () => new NotFoundException({ code: 'NOT_FOUND', message: 'Server not found.' });
const invalid = (code: string, message: string) => new UnprocessableEntityException({ code, message });

@Injectable()
export class ServerOpsService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(ServerOpsService.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private busy = false;

  constructor(
    private readonly db: DataSource,
    private readonly audit: AuditService,
    private readonly crypto: CryptoService,
    private readonly checker: CheckerService,
    private readonly router: RouterosService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit(): void {
    if (this.config.get<string>('MONITOR_AUTO') === 'false') return;
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  // The automatic cycle only checks reachability. It never logs in to the router,
  // so a wrong password can never flood the router log with failed logins.
  private async tick(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const rows: CheckRow[] = await this.db.query(CHECK_SQL);
      await mapLimit(rows, 5, (r) => this.checkRow(r, false));
    } catch (e) {
      this.log.error(`Server check failed: ${e instanceof Error ? e.message : 'unknown error'}`);
    } finally {
      this.busy = false;
    }
  }

  private async reachable(r: CheckRow): Promise<boolean> {
    const first = await this.checker.run({ ip: r.ip, method: 'tcp', port: r.winbox_port, protocol: 'http' });
    if (first.ok) return true;
    if (r.api_mode !== 'api' || !r.api_port) return false;
    const second = await this.checker.run({ ip: r.ip, method: 'tcp', port: r.api_port, protocol: 'http' });
    return second.ok;
  }

  private async checkRow(r: CheckRow, force: boolean): Promise<boolean> {
    const ok = await this.reachable(r);
        const before: Array<{ status: string }> = await this.db.query(
      `SELECT status FROM server_status WHERE server_id = $1`,
      [r.id],
    );
    await this.db.query(
      `INSERT INTO server_status (server_id, status, last_check_at, last_online_at, consecutive_failures)
       VALUES ($1, CASE WHEN $2::boolean THEN 'online' ELSE 'offline' END, now(),
               CASE WHEN $2::boolean THEN now() END, CASE WHEN $2::boolean THEN 0 ELSE 1 END)
       ON CONFLICT (server_id) DO UPDATE SET
         status = CASE WHEN $2::boolean THEN 'online'
                       WHEN $3::boolean THEN 'offline'
                       WHEN server_status.status = 'online' AND server_status.consecutive_failures + 1 < 2 THEN 'online'
                       ELSE 'offline' END,
         last_check_at = now(),
         last_online_at = CASE WHEN $2::boolean THEN now() ELSE server_status.last_online_at END,
         consecutive_failures = CASE WHEN $2::boolean THEN 0 ELSE server_status.consecutive_failures + 1 END`,
      [r.id, ok, force],
    );
        const after: Array<{ status: string }> = await this.db.query(
      `SELECT status FROM server_status WHERE server_id = $1`,
      [r.id],
    );
    const was = before[0]?.status;
    const now = after[0]?.status;
    if (now && was !== now && (was !== undefined || now === 'offline')) {
      await this.db.query(
        `INSERT INTO notifications (kind, severity, title, ref_type, ref_id)
         SELECT $2::text, $3::text, s.name, 'server', s.id::text FROM servers s WHERE s.id = $1 AND s.notify_enabled`,
        [r.id, now === 'online' ? 'server_online' : 'server_offline', now === 'online' ? 'info' : 'critical'],
      );
    }

    if (force && ok && r.api_mode === 'api' && r.username && r.password_enc) {
      try {
        const p = await this.router.probe(r.ip, r.api_port ?? 8728, r.username, this.crypto.decrypt(r.password_enc));
        await this.db.query(
          `UPDATE servers SET routeros_version = $2, board_name = $3, router_identity = $4, updated_at = now() WHERE id = $1`,
          [r.id, p.version, p.boardName, p.identity],
        );
      } catch {
        /* wrong credentials or API disabled: the "Test connection" action shows the reason */
      }
    }
    return ok;
  }

  async overview(): Promise<ServerOverview[]> {
    const rows: OverviewRow[] = await this.db.query(
      `SELECT s.id, s.name, s.description, s.created_at, host(s.ip_address) AS ip_address, s.winbox_port,
              s.api_mode, s.api_port, s.routeros_version, s.board_name, s.router_identity, s.notify_enabled,
              c.username AS api_username, (c.server_id IS NOT NULL) AS has_credentials,
              st.status, st.last_check_at, count(d.id) AS device_count
       FROM servers s
       LEFT JOIN server_credentials c ON c.server_id = s.id
       LEFT JOIN server_status st ON st.server_id = s.id
       LEFT JOIN devices d ON d.server_id = s.id AND d.deleted_at IS NULL
       WHERE s.deleted_at IS NULL
       GROUP BY s.id, c.server_id, st.server_id
       ORDER BY lower(s.name)`,
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      deviceCount: Number(r.device_count),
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
      notifyEnabled: r.notify_enabled,
      status: r.status === 'online' ? 'online' : r.status === 'offline' ? 'offline' : 'unchecked',
      lastCheckAt: r.last_check_at,
      installState: !r.has_credentials ? 'none' : r.routeros_version ? 'installed' : 'pending',
    }));
  }

  async checkAll(actorId: string | null, ip: string | null): Promise<CheckSummary> {
    const rows: CheckRow[] = await this.db.query(CHECK_SQL);
    const results = await mapLimit(rows, 5, (r) => this.checkRow(r, true));
    const online = results.filter(Boolean).length;
    await this.audit.log(actorId, 'servers_checked', 'server', null, ip, { count: rows.length });
    return { checked: rows.length, online, offline: rows.length - online };
  }

  async setNotify(id: string, enabled: boolean, actorId: string | null, ip: string | null): Promise<{ ok: true }> {
    const rows: Array<{ id: string }> = await this.db.query(
      `UPDATE servers SET notify_enabled = $2, updated_at = now() WHERE id = $1 AND deleted_at IS NULL RETURNING id`,
      [id, enabled],
    );
    if (!rows[0]) throw notFound();
    await this.audit.log(actorId, enabled ? 'server_notify_on' : 'server_notify_off', 'server', id, ip);
    return { ok: true };
  }

  // Creates a fresh random password, stores it encrypted, and returns the script once.
  async installCode(id: string, systemIp: string, actorId: string | null, ip: string | null): Promise<InstallResult> {
    if (!isIPv4(systemIp)) throw invalid('SYSTEM_IP_INVALID', 'Invalid IP address.');
    const rows: Array<{ ip: string | null }> = await this.db.query(
      `SELECT host(ip_address) AS ip FROM servers WHERE id = $1 AND deleted_at IS NULL`,
      [id],
    );
    if (!rows[0]) throw notFound();
    if (!rows[0].ip) throw invalid('SERVER_IP_MISSING', 'Set the router IP address first.');

    const username = 'wantik-ro';
    const password = randomPassword();
    await this.db.transaction(async (m) => {
      await m.query(
        `INSERT INTO server_credentials (server_id, username, password_enc) VALUES ($1, $2, $3)
         ON CONFLICT (server_id) DO UPDATE
         SET username = EXCLUDED.username, password_enc = EXCLUDED.password_enc, updated_at = now()`,
        [id, username, this.crypto.encrypt(password)],
      );
      await m.query(
        `UPDATE servers SET api_mode = 'api', api_port = COALESCE(api_port, 8728),
                routeros_version = NULL, updated_at = now() WHERE id = $1`,
        [id],
      );
    });
    await this.audit.log(actorId, 'server_install_code', 'server', id, ip, { systemIp });
    return { username, script: buildScript(password, systemIp) };
  }
}