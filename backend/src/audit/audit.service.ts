import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Injectable()
export class AuditService {
  constructor(private readonly db: DataSource) {}

  async log(
    userId: string | null,
    action: string,
    entity: string,
    entityId: string | null,
    ip: string | null,
    details?: Record<string, unknown>,
  ): Promise<void> {
    await this.db.query(
      `INSERT INTO audit_logs (user_id, action, entity, entity_id, ip, details)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [userId, action, entity, entityId, ip, details ? JSON.stringify(details) : null],
    );
  }
}