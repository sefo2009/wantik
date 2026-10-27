import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateDeviceStatus1761100800000 implements MigrationInterface {
  name = 'CreateDeviceStatus1761100800000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS device_status (
        device_id uuid PRIMARY KEY REFERENCES devices(id) ON DELETE CASCADE,
        status varchar(10) NOT NULL,
        method varchar(10) NOT NULL,
        last_check_at timestamptz NOT NULL DEFAULT now(),
        last_online_at timestamptz,
        latency_ms integer,
        consecutive_failures integer NOT NULL DEFAULT 0,
        last_error varchar(60),
        CONSTRAINT ck_device_status CHECK (status IN ('online', 'offline')),
        CONSTRAINT ck_device_status_method CHECK (method IN ('icmp', 'tcp', 'http'))
      )
    `);
    await q.query(`CREATE INDEX IF NOT EXISTS ix_device_status_status ON device_status (status)`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS device_status`);
  }
}