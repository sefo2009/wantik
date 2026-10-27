import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSupportAndDishes1761100900000 implements MigrationInterface {
  name = 'CreateSupportAndDishes1761100900000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE support_attachments (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        area_id uuid NOT NULL REFERENCES areas(id),
        kind varchar(5) NOT NULL,
        mime varchar(30) NOT NULL,
        size_bytes integer NOT NULL,
        duration_ms integer,
        data bytea NOT NULL,
        created_by uuid REFERENCES users(id),
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT ck_support_att_kind CHECK (kind IN ('image', 'audio'))
      )`);
    await q.query(`
      CREATE TABLE support_messages (
        id bigserial PRIMARY KEY,
        area_id uuid NOT NULL REFERENCES areas(id),
        sender_role varchar(5) NOT NULL,
        sender_id uuid REFERENCES users(id),
        body varchar(2000),
        attachment_id uuid UNIQUE REFERENCES support_attachments(id),
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT ck_support_sender CHECK (sender_role IN ('admin', 'area')),
        CONSTRAINT ck_support_content CHECK (body IS NOT NULL OR attachment_id IS NOT NULL)
      )`);
    await q.query(`CREATE INDEX ix_support_messages_area ON support_messages (area_id, id DESC)`);
    await q.query(`
      CREATE TABLE support_reads (
        area_id uuid NOT NULL REFERENCES areas(id),
        side varchar(5) NOT NULL,
        last_read_id bigint NOT NULL DEFAULT 0,
        PRIMARY KEY (area_id, side),
        CONSTRAINT ck_support_reads_side CHECK (side IN ('admin', 'area'))
      )`);
    await q.query(`
      CREATE TABLE dishes (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        kind varchar(7) NOT NULL,
        name varchar(120) NOT NULL,
        area_id uuid REFERENCES areas(id),
        account_name varchar(120),
        line_number varchar(40),
        package_gb numeric(10,2),
        used_gb numeric(10,2) NOT NULL DEFAULT 0,
        renewal_date date,
        latitude numeric(9,6),
        longitude numeric(9,6),
        notes varchar(1000),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz,
        CONSTRAINT ck_dishes_kind CHECK (kind IN ('send', 'receive')),
        CONSTRAINT ck_dishes_package CHECK (package_gb IS NULL OR package_gb >= 0),
        CONSTRAINT ck_dishes_used CHECK (used_gb >= 0),
        CONSTRAINT ck_dishes_lat CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
        CONSTRAINT ck_dishes_lng CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180)
      )`);
    await q.query(`CREATE UNIQUE INDEX uq_dishes_name ON dishes (kind, lower(name)) WHERE deleted_at IS NULL`);
    await q.query(`CREATE INDEX ix_dishes_kind ON dishes (kind) WHERE deleted_at IS NULL`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE dishes`);
    await q.query(`DROP TABLE support_reads`);
    await q.query(`DROP TABLE support_messages`);
    await q.query(`DROP TABLE support_attachments`);
  }
}