import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import type { DishDto } from './dto/dishes.dto';

export interface DishView {
  id: string;
  kind: string;
  name: string;
  areaId: string | null;
  areaName: string | null;
  accountName: string | null;
  lineNumber: string | null;
  packageGb: number | null;
  usedGb: number;
  renewalDate: string | null;
  daysLeft: number | null;
  notes: string | null;
  createdAt: string;
}

interface Row {
  id: string;
  kind: string;
  name: string;
  area_id: string | null;
  area_name: string | null;
  account_name: string | null;
  line_number: string | null;
  package_gb: number | null;
  used_gb: number;
  renewal_date: string | null;
  days_left: number | null;
  notes: string | null;
  created_at: string;
}

const SELECT = `
  SELECT d.id, d.kind, d.name, d.area_id, a.name AS area_name, d.account_name, d.line_number,
         d.package_gb::float8 AS package_gb, d.used_gb::float8 AS used_gb,
         to_char(d.renewal_date, 'YYYY-MM-DD') AS renewal_date,
         (d.renewal_date - current_date) AS days_left, d.notes, d.created_at
  FROM dishes d
  LEFT JOIN areas a ON a.id = d.area_id AND a.deleted_at IS NULL`;

const view = (r: Row): DishView => ({
  id: r.id,
  kind: r.kind,
  name: r.name,
  areaId: r.area_id,
  areaName: r.area_name,
  accountName: r.account_name,
  lineNumber: r.line_number,
  packageGb: r.package_gb,
  usedGb: r.used_gb,
  renewalDate: r.renewal_date,
  daysLeft: r.days_left,
  notes: r.notes,
  createdAt: r.created_at,
});

const notFound = () => new NotFoundException({ code: 'NOT_FOUND', message: 'Dish not found.' });
const invalid = (code: string, message: string) => new UnprocessableEntityException({ code, message });
const text = (s?: string | null): string | null => s?.trim() || null;

@Injectable()
export class DishesService {
  constructor(
    private readonly db: DataSource,
    private readonly audit: AuditService,
  ) {}

  async list(kind: string): Promise<DishView[]> {
    const rows: Row[] = await this.db.query(
      `${SELECT} WHERE d.deleted_at IS NULL AND d.kind = $1 ORDER BY lower(d.name)`,
      [kind],
    );
    return rows.map(view);
  }

  private async one(id: string): Promise<DishView | null> {
    const rows: Row[] = await this.db.query(`${SELECT} WHERE d.id = $1 AND d.deleted_at IS NULL`, [id]);
    return rows[0] ? view(rows[0]) : null;
  }

  private async check(dto: DishDto): Promise<void> {
    if (dto.areaId) {
      const r = await this.db.query(`SELECT 1 FROM areas WHERE id = $1 AND deleted_at IS NULL`, [dto.areaId]);
      if (r.length === 0) throw invalid('AREA_INVALID', 'Area does not exist.');
    }
    if (dto.renewalDate) {
      const d = new Date(`${dto.renewalDate}T00:00:00Z`);
      if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== dto.renewalDate) {
        throw invalid('DATE_INVALID', 'The renewal date is not valid.');
      }
    }
  }

  async create(dto: DishDto, actorId: string | null, ip: string | null): Promise<DishView> {
    await this.check(dto);
    try {
      const rows: Array<{ id: string }> = await this.db.query(
        `INSERT INTO dishes (kind, name, area_id, account_name, line_number, package_gb, used_gb, renewal_date, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
        [
          dto.kind,
          dto.name.trim(),
          dto.areaId ?? null,
          text(dto.accountName),
          text(dto.lineNumber),
          dto.packageGb ?? null,
          dto.usedGb ?? 0,
          dto.renewalDate ?? null,
          text(dto.notes),
        ],
      );
      await this.audit.log(actorId, 'dish_created', 'dish', rows[0].id, ip, { name: dto.name.trim(), kind: dto.kind });
      const created = await this.one(rows[0].id);
      if (!created) throw notFound();
      return created;
    } catch (e) {
      throw this.mapConflict(e);
    }
  }

  async update(id: string, dto: DishDto, actorId: string | null, ip: string | null): Promise<DishView> {
    if (!(await this.one(id))) throw notFound();
    await this.check(dto);
    try {
      await this.db.query(
        `UPDATE dishes SET kind = $2, name = $3, area_id = $4, account_name = $5, line_number = $6,
                package_gb = $7, used_gb = $8, renewal_date = $9, notes = $10, updated_at = now()
         WHERE id = $1`,
        [
          id,
          dto.kind,
          dto.name.trim(),
          dto.areaId ?? null,
          text(dto.accountName),
          text(dto.lineNumber),
          dto.packageGb ?? null,
          dto.usedGb ?? 0,
          dto.renewalDate ?? null,
          text(dto.notes),
        ],
      );
    } catch (e) {
      throw this.mapConflict(e);
    }
    await this.audit.log(actorId, 'dish_updated', 'dish', id, ip, { name: dto.name.trim() });
    const updated = await this.one(id);
    if (!updated) throw notFound();
    return updated;
  }

  async remove(id: string, actorId: string | null, ip: string | null): Promise<void> {
    const rows: Array<{ id: string }> = await this.db.query(
      `UPDATE dishes SET deleted_at = now(), updated_at = now() WHERE id = $1 AND deleted_at IS NULL RETURNING id`,
      [id],
    );
    if (!rows[0]) throw notFound();
    await this.audit.log(actorId, 'dish_deleted', 'dish', id, ip);
  }

  private mapConflict(e: unknown): unknown {
    const d = (e as { driverError?: { code?: string; constraint?: string } }).driverError;
    if (d?.code === '23505' && d.constraint === 'uq_dishes_name') {
      return new ConflictException({ code: 'DISH_NAME_TAKEN', message: 'A dish with this name already exists.' });
    }
    return e;
  }
}