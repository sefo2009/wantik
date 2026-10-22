import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { argon2id, hash } from 'argon2';
import { AuditService } from '../audit/audit.service';
import type { CreateAreaDto } from './dto/areas.dto';

export interface AreaView {
  id: string;
  name: string;
  isActive: boolean;
  userId: string | null;
  username: string | null;
  createdAt: string;
}

interface AreaRow {
  id: string;
  name: string;
  is_active: boolean;
  created_at: string;
  user_id: string | null;
  username: string | null;
}

function toView(r: AreaRow): AreaView {
  return {
    id: r.id,
    name: r.name,
    isActive: r.is_active,
    userId: r.user_id,
    username: r.username,
    createdAt: r.created_at,
  };
}

@Injectable()
export class AreasService {
  constructor(
    private readonly db: DataSource,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<AreaView[]> {
    const rows: AreaRow[] = await this.db.query(
      `SELECT a.id, a.name, a.is_active, a.created_at, u.id AS user_id, u.username
       FROM areas a
       LEFT JOIN users u ON u.area_id = a.id AND u.deleted_at IS NULL
       WHERE a.deleted_at IS NULL
       ORDER BY lower(a.name)`,
    );
    return rows.map(toView);
  }

  async create(dto: CreateAreaDto, actorId: string | null, ip: string | null): Promise<AreaView> {
    const passwordHash = await hash(dto.password, { type: argon2id });
    try {
      const view = await this.db.transaction(async (m) => {
        const a = await m.query(
          `INSERT INTO areas (name) VALUES ($1) RETURNING id, name, is_active, created_at`,
          [dto.name.trim()],
        );
        const u = await m.query(
          `INSERT INTO users (username, password_hash, role, area_id, locale)
           VALUES ($1, $2, 'technician', $3, 'ar') RETURNING id, username`,
          [dto.username, passwordHash, a[0].id],
        );
        return toView({ ...a[0], user_id: u[0].id, username: u[0].username });
      });
      await this.audit.log(actorId, 'area_created', 'area', view.id, ip, {
        name: view.name,
        username: view.username,
      });
      return view;
    } catch (e) {
      throw this.mapConflict(e);
    }
  }

  async resetPassword(areaId: string, password: string, actorId: string | null, ip: string | null): Promise<void> {
    const userId = await this.areaUserId(areaId);
    const passwordHash = await hash(password, { type: argon2id });
    await this.db.transaction(async (m) => {
      await m.query(
        `UPDATE users SET password_hash = $2, failed_attempts = 0, locked_until = NULL,
         updated_at = now() WHERE id = $1`,
        [userId, passwordHash],
      );
      await m.query(
        `UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`,
        [userId],
      );
    });
    await this.audit.log(actorId, 'area_password_reset', 'area', areaId, ip);
  }

  async setActive(areaId: string, active: boolean, actorId: string | null, ip: string | null): Promise<void> {
    const userId = await this.areaUserId(areaId);
    await this.db.transaction(async (m) => {
      await m.query(`UPDATE areas SET is_active = $2, updated_at = now() WHERE id = $1`, [areaId, active]);
      await m.query(`UPDATE users SET is_active = $2, updated_at = now() WHERE id = $1`, [userId, active]);
      if (!active) {
        await m.query(
          `UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`,
          [userId],
        );
      }
    });
    await this.audit.log(actorId, active ? 'area_activated' : 'area_deactivated', 'area', areaId, ip);
  }

  private async areaUserId(areaId: string): Promise<string> {
    const rows: Array<{ id: string }> = await this.db.query(
      `SELECT u.id FROM users u
       JOIN areas a ON a.id = u.area_id AND a.deleted_at IS NULL
       WHERE u.area_id = $1 AND u.deleted_at IS NULL`,
      [areaId],
    );
    if (!rows[0]) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Area not found.' });
    return rows[0].id;
  }

  private mapConflict(e: unknown): unknown {
    const d = (e as { driverError?: { code?: string; constraint?: string } }).driverError;
    if (d?.code === '23505') {
      if (d.constraint === 'uq_areas_name') {
        return new ConflictException({ code: 'AREA_NAME_TAKEN', message: 'Area name already exists.' });
      }
      if (d.constraint === 'uq_users_username') {
        return new ConflictException({ code: 'USERNAME_TAKEN', message: 'Username already exists.' });
      }
      return new ConflictException({ code: 'DUPLICATE', message: 'Duplicate value.' });
    }
    return e;
  }
}