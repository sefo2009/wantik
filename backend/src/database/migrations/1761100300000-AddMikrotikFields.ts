import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMikrotikFields1761100300000 implements MigrationInterface {
  name = 'AddMikrotikFields1761100300000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE devices
        ADD COLUMN winbox_port integer NOT NULL DEFAULT 8291,
        ADD COLUMN api_mode varchar(8) NOT NULL DEFAULT 'none',
        ADD COLUMN api_port integer,
        ADD COLUMN routeros_version varchar(30),
        ADD COLUMN board_name varchar(60),
        ADD COLUMN router_identity varchar(120),
        ADD CONSTRAINT ck_devices_winbox_port CHECK (winbox_port BETWEEN 1 AND 65535),
        ADD CONSTRAINT ck_devices_api_mode CHECK (api_mode IN ('none', 'api', 'api-ssl')),
        ADD CONSTRAINT ck_devices_api_port CHECK (api_port IS NULL OR api_port BETWEEN 1 AND 65535)
    `);
    await q.query(`
      CREATE TABLE device_credentials (
        device_id uuid PRIMARY KEY REFERENCES devices(id) ON DELETE CASCADE,
        username varchar(60) NOT NULL,
        password_enc text NOT NULL,
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE device_credentials`);
    await q.query(`
      ALTER TABLE devices
        DROP COLUMN winbox_port,
        DROP COLUMN api_mode,
        DROP COLUMN api_port,
        DROP COLUMN routeros_version,
        DROP COLUMN board_name,
        DROP COLUMN router_identity
    `);
  }
}