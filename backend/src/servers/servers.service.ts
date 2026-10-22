import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import type { ServerDto } from './dto/servers.dto';

export interface ServerView {
  id: string;
  name: string;
  description: string | null;
  deviceCount: number;
  createdAt: string;
}

interface ServerRow {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  device_count?: string | number;
}

function toView(r: ServerRow): ServerView {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    deviceCount: Number(r.device_count ?? 0),
    createdAt: r.created_at,
  };
}

@Injectable()
export class ServersService {
  constructor(
    private readonly db: DataSource,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<ServerView[]> {
    const rows: ServerRow[] = await this.db.query(
      `SELECT s.id, s.name, s.description, s.created_at,
              count(d.id) AS device_count
       FROM servers s
       LEFT JOIN devices d ON d.server_id = s.id AND d.deleted_at IS NULL
       WHERE s.deleted_at IS NULL
       GROUP BY s.id
       ORDER BY lower(s.name)`,
    );
    return rows.map(toView);
  }

  async create(dto: ServerDto, actorId: string | null, ip: string | null): Promise<ServerView> {
    try {
      const rows: ServerRow[] = await this.db.query(
        `INSERT INTO servers (name, description) VALUES ($1, $2)
         RETURNING id, name, description, created_at`,
        [dto.name.trim(), dto.description?.trim() || null],
      );
      const view = toView(rows[0]);
      await this.audit.log(actorId, 'server_created', 'server', view.id, ip, { name: view.name });
      return view;
    } catch (e) {
      throw this.mapConflict(e);
    }
  }

  async update(id: string, dto: ServerDto, actorId: string | null, ip: string | null): Promise<ServerView> {
    try {
      const rows: ServerRow[] = await this.db.query(
        `UPDATE servers SET name = $2, description = $3, updated_at = now()
         WHERE id = $1 AND deleted_at IS NULL
         RETURNING id, name, description, created_at`,
        [id, dto.name.trim(), dto.description?.trim() || null],
      );
      if (!rows[0]) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Server not found.' });
      await this.audit.log(actorId, 'server_updated', 'server', id, ip, { name: dto.name.trim() });
      return toView(rows[0]);
    } catch (e) {
      throw this.mapConflict(e);
    }
  }

  async remove(id: string, actorId: string | null, ip: string | null): Promise<void> {
    const exists: Array<{ id: string }> = await this.db.query(
      `SELECT id FROM servers WHERE id = $1 AND deleted_at IS NULL`,
      [id],
    );
    if (!exists[0]) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Server not found.' });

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