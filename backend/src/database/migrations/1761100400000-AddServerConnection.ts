import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddServerConnection1761100400000 implements MigrationInterface {
  name = 'AddServerConnection1761100400000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE servers
        ADD COLUMN ip_address inet,
        ADD COLUMN winbox_port integer NOT NULL DEFAULT 8291,
        ADD COLUMN api_mode varchar(8) NOT NULL DEFAULT 'none',
        ADD COLUMN api_port integer,
        ADD COLUMN routeros_version varchar(30),
        ADD COLUMN board_name varchar(60),
        ADD COLUMN router_identity varchar(120),
        ADD CONSTRAINT ck_servers_winbox_port CHECK (winbox_port BETWEEN 1 AND 65535),
        ADD CONSTRAINT ck_servers_api_mode CHECK (api_mode IN ('none', 'api')),
        ADD CONSTRAINT ck_servers_api_port CHECK (api_port IS NULL OR api_port BETWEEN 1 AND 65535)
    `);
    await q.query(`
      CREATE TABLE server_credentials (
        server_id uuid PRIMARY KEY REFERENCES servers(id) ON DELETE CASCADE,
        username varchar(60) NOT NULL,
        password_enc text NOT NULL,
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE server_credentials`);
    await q.query(`
      ALTER TABLE servers
        DROP COLUMN ip_address, DROP COLUMN winbox_port, DROP COLUMN api_mode, DROP COLUMN api_port,
        DROP COLUMN routeros_version, DROP COLUMN board_name, DROP COLUMN router_identity
    `);
  }
}