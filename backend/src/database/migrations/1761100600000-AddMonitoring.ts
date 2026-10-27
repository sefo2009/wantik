import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMonitoring1761100600000 implements MigrationInterface {
  name = 'AddMonitoring1761100600000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE devices ADD COLUMN notify_enabled boolean NOT NULL DEFAULT true`);
    await q.query(`
      CREATE TABLE device_events (
        id bigserial PRIMARY KEY,
        device_id uuid NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
        status varchar(10) NOT NULL,
        latency_ms integer,
        error varchar(60),
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT ck_device_events_status CHECK (status IN ('online', 'offline'))
      )
    `);
    await q.query(`CREATE INDEX ix_device_events_created ON device_events (created_at DESC)`);
    await q.query(`CREATE INDEX ix_device_events_device ON device_events (device_id, created_at DESC)`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE device_events`);
    await q.query(`ALTER TABLE devices DROP COLUMN notify_enabled`);
  }
}