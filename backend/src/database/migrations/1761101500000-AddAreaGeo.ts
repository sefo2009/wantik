import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAreaGeo1761101500000 implements MigrationInterface {
  name = 'AddAreaGeo1761101500000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE areas
        ADD COLUMN center_lat numeric(9,6),
        ADD COLUMN center_lng numeric(9,6),
        ADD COLUMN zoom smallint NOT NULL DEFAULT 15,
        ADD COLUMN geo_tried_at timestamptz,
        ADD CONSTRAINT ck_areas_center_lat CHECK (center_lat IS NULL OR center_lat BETWEEN -90 AND 90),
        ADD CONSTRAINT ck_areas_center_lng CHECK (center_lng IS NULL OR center_lng BETWEEN -180 AND 180),
        ADD CONSTRAINT ck_areas_zoom CHECK (zoom BETWEEN 3 AND 19)`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE areas
        DROP CONSTRAINT ck_areas_zoom, DROP CONSTRAINT ck_areas_center_lng, DROP CONSTRAINT ck_areas_center_lat,
        DROP COLUMN geo_tried_at, DROP COLUMN zoom, DROP COLUMN center_lng, DROP COLUMN center_lat`);
  }
}