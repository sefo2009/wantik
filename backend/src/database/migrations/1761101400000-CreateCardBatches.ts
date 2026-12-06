import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCardBatches1761101400000 implements MigrationInterface {
  name = 'CreateCardBatches1761101400000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE card_batches (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        number bigserial NOT NULL UNIQUE,
        server_id uuid NOT NULL REFERENCES servers(id),
        area_id uuid REFERENCES areas(id),
        package_id uuid NOT NULL REFERENCES card_packages(id),
        design_id uuid REFERENCES card_designs(id),
        card_type varchar(8) NOT NULL,
        username_digits integer NOT NULL,
        password_digits integer,
        price numeric(10,2) NOT NULL,
        total integer NOT NULL,
        status varchar(8) NOT NULL DEFAULT 'pending',
        created_by uuid REFERENCES users(id),
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT ck_batches_type CHECK (card_type IN ('userpass', 'useronly')),
        CONSTRAINT ck_batches_user_digits CHECK (username_digits IN (8, 10, 12, 14, 16)),
        CONSTRAINT ck_batches_pass_digits CHECK (password_digits IS NULL OR password_digits BETWEEN 4 AND 8),
        CONSTRAINT ck_batches_total CHECK (total BETWEEN 1 AND 1000),
        CONSTRAINT ck_batches_price CHECK (price >= 0),
        CONSTRAINT ck_batches_status CHECK (status IN ('pending', 'ready', 'partial'))
      )`);
    await q.query(`
      CREATE TABLE cards (
        id bigserial PRIMARY KEY,
        batch_id uuid NOT NULL REFERENCES card_batches(id) ON DELETE CASCADE,
        server_id uuid NOT NULL REFERENCES servers(id),
        serial integer NOT NULL,
        username varchar(20) NOT NULL,
        password varchar(20),
        pushed boolean NOT NULL DEFAULT false,
        state varchar(8) NOT NULL DEFAULT 'unused',
        used_bytes bigint NOT NULL DEFAULT 0,
        uptime_sec integer NOT NULL DEFAULT 0,
        checked_at timestamptz,
        CONSTRAINT ck_cards_state CHECK (state IN ('unused', 'used', 'expired'))
      )`);
    await q.query(`CREATE UNIQUE INDEX uq_cards_server_username ON cards (server_id, username)`);
    await q.query(`CREATE INDEX ix_cards_batch ON cards (batch_id)`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE cards`);
    await q.query(`DROP TABLE card_batches`);
  }
}