import { MigrationInterface, QueryRunner } from 'typeorm';

export class ServerStatus1761100700000 implements MigrationInterface {
  name = 'ServerStatus1761100700000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE servers ADD COLUMN notify_enabled boolean NOT NULL DEFAULT true`);
    await q.query(`
      CREATE TABLE server_status (
        server_id uuid PRIMARY KEY REFERENCES servers(id) ON DELETE CASCADE,
        status varchar(10) NOT NULL,
        last_check_at timestamptz NOT NULL DEFAULT now(),
        last_online_at timestamptz,
        consecutive_failures integer NOT NULL DEFAULT 0,
        CONSTRAINT ck_server_status CHECK (status IN ('online', 'offline'))
      )
    `);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE server_status`);
    await q.query(`ALTER TABLE servers DROP COLUMN notify_enabled`);
  }
}