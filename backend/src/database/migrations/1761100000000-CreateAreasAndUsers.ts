import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAreasAndUsers1761100000000 implements MigrationInterface {
  name = 'CreateAreasAndUsers1761100000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE areas (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name varchar(120) NOT NULL,
        is_active boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz
      )`);
    await q.query(
      `CREATE UNIQUE INDEX uq_areas_name ON areas (lower(name)) WHERE deleted_at IS NULL`,
    );
    await q.query(
      `CREATE TYPE user_role AS ENUM ('admin', 'technician', 'viewer')`,
    );
    await q.query(`
      CREATE TABLE users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        username varchar(60) NOT NULL,
        password_hash text NOT NULL,
        role user_role NOT NULL,
        area_id uuid REFERENCES areas(id),
        locale varchar(2) NOT NULL DEFAULT 'ar',
        is_active boolean NOT NULL DEFAULT true,
        failed_attempts integer NOT NULL DEFAULT 0,
        locked_until timestamptz,
        last_login_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz,
        CONSTRAINT ck_users_area CHECK (
          (role = 'technician' AND area_id IS NOT NULL)
          OR (role <> 'technician' AND area_id IS NULL)
        )
      )`);
    await q.query(
      `CREATE UNIQUE INDEX uq_users_username ON users (lower(username)) WHERE deleted_at IS NULL`,
    );
    await q.query(
      `CREATE UNIQUE INDEX uq_users_area ON users (area_id) WHERE area_id IS NOT NULL AND deleted_at IS NULL`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE users`);
    await q.query(`DROP TYPE user_role`);
    await q.query(`DROP TABLE areas`);
  }
}