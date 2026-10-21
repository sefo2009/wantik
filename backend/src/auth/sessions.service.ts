import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createHash } from 'crypto';
import type { SessionUser } from './auth.service';

@Injectable()
export class SessionsService {
  constructor(private readonly db: DataSource) {}

  private hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  async validate(token: string): Promise<SessionUser | null> {
    const rows = await this.db.query(
      `SELECT u.id, u.username, u.role, u.area_id, u.locale
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1
         AND s.revoked_at IS NULL
         AND s.expires_at > now()
         AND u.is_active = true
         AND u.deleted_at IS NULL`,
      [this.hash(token)],
    );
    const r = rows[0];
    if (!r) return null;
    return {
      id: r.id,
      username: r.username,
      role: r.role,
      areaId: r.area_id,
      locale: r.locale,
    };
  }

  async revoke(token: string): Promise<void> {
    await this.db.query(
      `UPDATE sessions SET revoked_at = now()
       WHERE token_hash = $1 AND revoked_at IS NULL`,
      [this.hash(token)],
    );
  }
}