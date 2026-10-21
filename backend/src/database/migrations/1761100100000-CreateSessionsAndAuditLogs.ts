import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSessionsAndAuditLogs1761100100000
  implements MigrationInterface
{
  name = 'CreateSessionsAndAuditLogs1761100100000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE sessions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash char(64) NOT NULL UNIQUE,
        remember boolean NOT NULL DEFAULT false,
        ip varchar(64),
        user_agent varchar(300),
        expires_at timestamptz NOT NULL,
        revoked_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`CREATE INDEX ix_sessions_user ON sessions (user_id)`);
    await q.query(`
      CREATE TABLE audit_logs (
        id bigserial PRIMARY KEY,
        user_id uuid REFERENCES users(id),
        action varchar(60) NOT NULL,
        entity varchar(60),
        entity_id varchar(60),
        details jsonb,
        ip varchar(64),
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(
      `CREATE INDEX ix_audit_created ON audit_logs (created_at DESC)`,
    );
    await q.query(`CREATE INDEX ix_audit_user ON audit_logs (user_id)`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE audit_logs`);
    await q.query(`DROP TABLE sessions`);
  }
}