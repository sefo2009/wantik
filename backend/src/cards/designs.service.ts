import {
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import type { DesignDto } from './dto/cards.dto';

export const FONTS = ['Cairo', 'Inter', 'Arial', 'Tahoma', 'Courier New'];
export const BG_MAX = 1.5 * 1024 * 1024;

interface El {
  visible: boolean;
  x: number;
  y: number;
  size: number;
  color: string;
  weight: 'normal' | 'bold';
  font: string;
}

export interface Layout {
  title: El & { text: string };
  username: El;
  password: El;
  price: El & { suffix: string };
}

const base = (x: number, y: number, size: number, color: string, weight: 'normal' | 'bold', font: string): El => ({
  visible: true,
  x,
  y,
  size,
  color,
  weight,
  font,
});

export const DEFAULT_LAYOUT: Layout = {
  title: { ...base(50, 16, 11, '#0b6e55', 'bold', 'Cairo'), text: 'WANTIK' },
  username: base(50, 46, 16, '#1d2b26', 'bold', 'Courier New'),
  password: base(50, 66, 14, '#3d4d46', 'normal', 'Courier New'),
  price: { ...base(88, 88, 10, '#b45e06', 'bold', 'Cairo'), suffix: '' },
};

const rec = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const num = (v: unknown, d: number, lo: number, hi: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v * 10) / 10)) : d;
const col = (v: unknown, d: string): string => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : d);
const short = (v: unknown, d: string, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : d);

function el(raw: unknown, d: El): El {
  const r = rec(raw);
  const w = r.weight;
  const f = r.font;
  return {
    visible: typeof r.visible === 'boolean' ? r.visible : d.visible,
    x: num(r.x, d.x, 0, 100),
    y: num(r.y, d.y, 0, 100),
    size: num(r.size, d.size, 4, 60),
    color: col(r.color, d.color),
    weight: w === 'bold' || w === 'normal' ? w : d.weight,
    font: typeof f === 'string' && FONTS.includes(f) ? f : d.font,
  };
}

// Anything the browser sends is clamped and whitelisted here before it is stored.
export function normalizeLayout(raw: unknown): Layout {
  const r = rec(raw);
  const d = DEFAULT_LAYOUT;
  return {
    title: { ...el(r.title, d.title), text: short(rec(r.title).text, d.title.text, 60) },
    username: el(r.username, d.username),
    password: el(r.password, d.password),
    price: { ...el(r.price, d.price), suffix: short(rec(r.price).suffix, d.price.suffix, 12) },
  };
}

export interface DesignView {
  id: string;
  name: string;
  widthMm: number;
  heightMm: number;
  bgColor: string;
  hasBackground: boolean;
  layout: Layout;
  updatedAt: string;
}

interface Row {
  id: string;
  name: string;
  width_mm: number;
  height_mm: number;
  bg_color: string;
  layout: unknown;
  has_bg: boolean;
  updated_at: string;
}

const SELECT = `
  SELECT id, name, width_mm::float8 AS width_mm, height_mm::float8 AS height_mm, bg_color, layout,
         (bg_data IS NOT NULL) AS has_bg, updated_at
  FROM card_designs`;

const view = (r: Row): DesignView => ({
  id: r.id,
  name: r.name,
  widthMm: r.width_mm,
  heightMm: r.height_mm,
  bgColor: r.bg_color,
  hasBackground: r.has_bg,
  layout: normalizeLayout(r.layout),
  updatedAt: r.updated_at,
});

const notFound = () => new NotFoundException({ code: 'NOT_FOUND', message: 'Design not found.' });

// The type comes from the file's real first bytes, never from the name or the browser's header.
function sniff(b: Buffer): string | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

@Injectable()
export class DesignsService {
  constructor(
    private readonly db: DataSource,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<DesignView[]> {
    const rows: Row[] = await this.db.query(`${SELECT} WHERE deleted_at IS NULL ORDER BY lower(name)`);
    return rows.map(view);
  }

  private async one(id: string): Promise<DesignView | null> {
    const rows: Row[] = await this.db.query(`${SELECT} WHERE id = $1 AND deleted_at IS NULL`, [id]);
    return rows[0] ? view(rows[0]) : null;
  }

  async create(dto: DesignDto, actorId: string | null, ip: string | null): Promise<DesignView> {
    const rows: Array<{ id: string }> = await this.db.query(
      `INSERT INTO card_designs (name, width_mm, height_mm, bg_color, layout)
       VALUES ($1, $2, $3, $4, $5::jsonb) RETURNING id`,
      [dto.name.trim(), dto.widthMm, dto.heightMm, dto.bgColor.toLowerCase(), JSON.stringify(normalizeLayout(dto.layout))],
    );
    await this.audit.log(actorId, 'design_created', 'design', rows[0].id, ip, { name: dto.name.trim() });
    const created = await this.one(rows[0].id);
    if (!created) throw notFound();
    return created;
  }

  async update(id: string, dto: DesignDto, actorId: string | null, ip: string | null): Promise<DesignView> {
    const rows: Array<{ id: string }> = await this.db.query(
      `UPDATE card_designs SET name = $2, width_mm = $3, height_mm = $4, bg_color = $5, layout = $6::jsonb,
              updated_at = now()
       WHERE id = $1 AND deleted_at IS NULL RETURNING id`,
      [id, dto.name.trim(), dto.widthMm, dto.heightMm, dto.bgColor.toLowerCase(), JSON.stringify(normalizeLayout(dto.layout))],
    );
    if (!rows[0]) throw notFound();
    await this.audit.log(actorId, 'design_updated', 'design', id, ip, { name: dto.name.trim() });
    const updated = await this.one(id);
    if (!updated) throw notFound();
    return updated;
  }

  async remove(id: string, actorId: string | null, ip: string | null): Promise<void> {
    const rows: Array<{ id: string }> = await this.db.query(
      `UPDATE card_designs SET deleted_at = now(), updated_at = now() WHERE id = $1 AND deleted_at IS NULL RETURNING id`,
      [id],
    );
    if (!rows[0]) throw notFound();
    await this.audit.log(actorId, 'design_deleted', 'design', id, ip);
  }

  async setBackground(id: string, body: Buffer, actorId: string | null, ip: string | null): Promise<{ ok: true }> {
    const mime = sniff(body);
    if (!mime) throw new UnsupportedMediaTypeException({ code: 'BAD_FILE', message: 'Use a JPG, PNG or WEBP image.' });
    if (body.length > BG_MAX) throw new PayloadTooLargeException({ code: 'TOO_LARGE', message: 'Image is too large.' });
    const rows: Array<{ id: string }> = await this.db.query(
      `UPDATE card_designs SET bg_mime = $2, bg_data = $3, updated_at = now()
       WHERE id = $1 AND deleted_at IS NULL RETURNING id`,
      [id, mime, body],
    );
    if (!rows[0]) throw notFound();
    await this.audit.log(actorId, 'design_background_set', 'design', id, ip, { bytes: body.length });
    return { ok: true };
  }

  async clearBackground(id: string, actorId: string | null, ip: string | null): Promise<{ ok: true }> {
    const rows: Array<{ id: string }> = await this.db.query(
      `UPDATE card_designs SET bg_mime = NULL, bg_data = NULL, updated_at = now()
       WHERE id = $1 AND deleted_at IS NULL RETURNING id`,
      [id],
    );
    if (!rows[0]) throw notFound();
    await this.audit.log(actorId, 'design_background_cleared', 'design', id, ip);
    return { ok: true };
  }

  async background(id: string): Promise<{ mime: string; data: Buffer }> {
    const rows: Array<{ bg_mime: string | null; bg_data: Buffer | null }> = await this.db.query(
      `SELECT bg_mime, bg_data FROM card_designs WHERE id = $1 AND deleted_at IS NULL`,
      [id],
    );
    const r = rows[0];
    if (!r?.bg_data || !r.bg_mime) throw notFound();
    return { mime: r.bg_mime, data: r.bg_data };
  }
}