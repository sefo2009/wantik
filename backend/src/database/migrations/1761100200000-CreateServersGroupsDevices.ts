import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateServersGroupsDevices1761100200000 implements MigrationInterface {
  name = 'CreateServersGroupsDevices1761100200000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE servers (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name varchar(120) NOT NULL,
        description varchar(500),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz
      )`);
    await q.query(
      `CREATE UNIQUE INDEX uq_servers_name ON servers (lower(name)) WHERE deleted_at IS NULL`,
    );

    await q.query(`
      CREATE TABLE device_groups (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name varchar(120) NOT NULL,
        server_id uuid REFERENCES servers(id),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz
      )`);
    await q.query(`
      CREATE UNIQUE INDEX uq_groups_name ON device_groups
        (lower(name), COALESCE(server_id, '00000000-0000-0000-0000-000000000000'::uuid))
        WHERE deleted_at IS NULL`);
    await q.query(`CREATE INDEX ix_groups_server ON device_groups (server_id)`);

    await q.query(`
      CREATE TABLE devices (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name varchar(120) NOT NULL,
        identifier varchar(60),
        ip_address inet,
        area_id uuid NOT NULL REFERENCES areas(id),
        server_id uuid REFERENCES servers(id),
        group_id uuid REFERENCES device_groups(id),
        latitude numeric(9,6) NOT NULL,
        longitude numeric(9,6) NOT NULL,
        device_type varchar(40),
        protocol varchar(5) NOT NULL DEFAULT 'http',
        port integer NOT NULL DEFAULT 80,
        check_method varchar(10) NOT NULL DEFAULT 'icmp',
        check_interval_sec integer NOT NULL DEFAULT 60,
        failure_threshold integer NOT NULL DEFAULT 3,
        monitoring_enabled boolean NOT NULL DEFAULT false,
        is_draft boolean NOT NULL DEFAULT false,
        notes varchar(1000),
        created_by uuid REFERENCES users(id),
        updated_by uuid REFERENCES users(id),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz,
        CONSTRAINT ck_devices_lat CHECK (latitude BETWEEN -90 AND 90),
        CONSTRAINT ck_devices_lng CHECK (longitude BETWEEN -180 AND 180),
        CONSTRAINT ck_devices_protocol CHECK (protocol IN ('http', 'https')),
        CONSTRAINT ck_devices_port CHECK (port BETWEEN 1 AND 65535),
        CONSTRAINT ck_devices_method CHECK (check_method IN ('icmp', 'tcp', 'http')),
        CONSTRAINT ck_devices_interval CHECK (check_interval_sec BETWEEN 10 AND 3600),
        CONSTRAINT ck_devices_threshold CHECK (failure_threshold BETWEEN 1 AND 20),
        CONSTRAINT ck_devices_complete CHECK (is_draft OR ip_address IS NOT NULL)
      )`);
    await q.query(
      `CREATE UNIQUE INDEX uq_devices_identifier ON devices (lower(identifier)) WHERE identifier IS NOT NULL AND deleted_at IS NULL`,
    );
    await q.query(`CREATE INDEX ix_devices_area ON devices (area_id) WHERE deleted_at IS NULL`);
    await q.query(`CREATE INDEX ix_devices_server ON devices (server_id) WHERE deleted_at IS NULL`);
    await q.query(`CREATE INDEX ix_devices_group ON devices (group_id) WHERE deleted_at IS NULL`);
    await q.query(`CREATE INDEX ix_devices_ip ON devices (ip_address)`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE devices`);
    await q.query(`DROP TABLE device_groups`);
    await q.query(`DROP TABLE servers`);
  }
}