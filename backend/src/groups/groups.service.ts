import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import type { GroupDto } from './dto/groups.dto';

export interface GroupView {
  id: string;
  name: string;
  serverId: string | null;
  serverName: string | null;
  deviceCount: number;
  createdAt: string;
}

interface GroupRow {
  id: string;
  name: string;
  server_id: string | null;
  server_name: string | null;
  device_count: string;
  created_at: string;
}

const SELECT = `
  SELECT g.id, g.name, g.server_id, s.name AS server_name, g.created_at, count(d.id) AS device_count
  FROM device_groups g
  LEFT JOIN servers s ON s.id = g.server_id AND s.deleted_at IS NULL
  LEFT JOIN devices d ON d.group_id = g.id AND d.deleted_at IS NULL`;

const view = (r: GroupRow): GroupView => ({
  id: r.id,
  name: r.name,
  serverId: r.server_id,
  serverName: r.server_name,
  deviceCount: Number(r.device_count),
  createdAt: r.created_at,
});

const notFound = () => new NotFoundException({ code: 'NOT_FOUND', message: 'Group not found.' });

@Injectable()
export class GroupsService {
  constructor(
    private readonly db: DataSource,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<GroupView[]> {
    const rows: GroupRow[] = await this.db.query(
      `${SELECT} WHERE g.deleted_at IS NULL GROUP BY g.id, s.name ORDER BY lower(g.name)`,
    );
    return rows.map(view);
  }

  private async one(id: string): Promise<GroupView | null> {
    const rows: GroupRow[] = await this.db.query(
      `${SELECT} WHERE g.id = $1 AND g.deleted_at IS NULL GROUP BY g.id, s.name`,
      [id],
    );
    return rows[0] ? view(rows[0]) : null;
  }

  private async checkServer(serverId?: string | null): Promise<void> {
    if (!serverId) return;
    const r = await this.db.query(`SELECT 1 FROM servers WHERE id = $1 AND deleted_at IS NULL`, [serverId]);
    if (r.length === 0) throw new UnprocessableEntityException({ code: 'SERVER_INVALID', message: 'Server does not exist.' });
  }

  async create(dto: GroupDto, actorId: string | null, ip: string | null): Promise<GroupView> {
    await this.checkServer(dto.serverId);
    try {
      const rows: Array<{ id: string }> = await this.db.query(
        `INSERT INTO device_groups (name, server_id) VALUES ($1, $2) RETURNING id`,
        [dto.name.trim(), dto.serverId ?? null],
      );
      await this.audit.log(actorId, 'group_created', 'group', rows[0].id, ip, { name: dto.name.trim() });
      const created = await this.one(rows[0].id);
      if (!created) throw notFound();
      return created;
    } catch (e) {
      throw this.mapConflict(e);
    }
  }

  async update(id: string, dto: GroupDto, actorId: string | null, ip: string | null): Promise<GroupView> {
    if (!(await this.one(id))) throw notFound();
    await this.checkServer(dto.serverId);
    if (dto.serverId) {
      const clash = await this.db.query(
        `SELECT 1 FROM devices
         WHERE group_id = $1 AND deleted_at IS NULL AND server_id IS NOT NULL AND server_id <> $2::uuid LIMIT 1`,
        [id, dto.serverId],
      );
      if (clash.length > 0) {
        throw new ConflictException({
          code: 'GROUP_SERVER_CONFLICT',
          message: 'Some devices of this group belong to another server.',
        });
      }
    }
    try {
      await this.db.query(
        `UPDATE device_groups SET name = $2, server_id = $3, updated_at = now() WHERE id = $1`,
        [id, dto.name.trim(), dto.serverId ?? null],
      );
    } catch (e) {
      throw this.mapConflict(e);
    }
    await this.audit.log(actorId, 'group_updated', 'group', id, ip, { name: dto.name.trim() });
    const updated = await this.one(id);
    if (!updated) throw notFound();
    return updated;
  }

  async remove(id: string, actorId: string | null, ip: string | null): Promise<void> {
    const g = await this.one(id);
    if (!g) throw notFound();
    if (g.deviceCount > 0) {
      throw new ConflictException({
        code: 'GROUP_HAS_DEVICES',
        message: 'Move the devices of this group first.',
      });
    }
    await this.db.query(`UPDATE device_groups SET deleted_at = now(), updated_at = now() WHERE id = $1`, [id]);
    await this.audit.log(actorId, 'group_deleted', 'group', id, ip);
  }

  private mapConflict(e: unknown): unknown {
    const d = (e as { driverError?: { code?: string; constraint?: string } }).driverError;
    if (d?.code === '23505' && d.constraint === 'uq_groups_name') {
      return new ConflictException({ code: 'GROUP_NAME_TAKEN', message: 'Group name already exists.' });
    }
    return e;
  }
}