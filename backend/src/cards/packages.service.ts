import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { CardServersService } from './card-servers.service';
import type { PackageDto } from './dto/cards.dto';
import { HotspotService, routerError } from './hotspot.service';

export const PROFILE_PREFIX = 'wt-';

// RouterOS reads rate-limit as "upload/download" from the client's point of view.
export function rateLimit(down: number | null, up: number | null): string {
  if (down === null && up === null) return '';
  const d = down ?? up;
  const u = up ?? down;
  return `${u}M/${d}M`;
}

export interface PackageView {
  id: string;
  name: string;
  profileName: string;
  routerProfile: string;
  price: number;
  downloadMbps: number | null;
  uploadMbps: number | null;
  sharedUsers: number;
  quotaMb: number | null;
  uptimeHours: number | null;
  macCookie: boolean;
  macCookieDays: number | null;
  notes: string | null;
  createdAt: string;
}

interface Row {
  id: string;
  name: string;
  profile_name: string;
  price: number;
  download_mbps: number | null;
  upload_mbps: number | null;
  shared_users: number;
  quota_mb: number | null;
  uptime_hours: number | null;
  mac_cookie: boolean;
  mac_cookie_days: number | null;
  notes: string | null;
  created_at: string;
}

const SELECT = `
  SELECT id, name, profile_name, price::float8 AS price, download_mbps, upload_mbps, shared_users,
         quota_mb, uptime_hours, mac_cookie, mac_cookie_days, notes, created_at
  FROM card_packages`;

const view = (r: Row): PackageView => ({
  id: r.id,
  name: r.name,
  profileName: r.profile_name,
  routerProfile: `${PROFILE_PREFIX}${r.profile_name}`,
  price: r.price,
  downloadMbps: r.download_mbps,
  uploadMbps: r.upload_mbps,
  sharedUsers: r.shared_users,
  quotaMb: r.quota_mb,
  uptimeHours: r.uptime_hours,
  macCookie: r.mac_cookie,
  macCookieDays: r.mac_cookie_days,
  notes: r.notes,
  createdAt: r.created_at,
});

const notFound = () => new NotFoundException({ code: 'NOT_FOUND', message: 'Package not found.' });

@Injectable()
export class PackagesService {
  constructor(
    private readonly db: DataSource,
    private readonly audit: AuditService,
    private readonly servers: CardServersService,
    private readonly hotspot: HotspotService,
  ) {}

  async list(): Promise<PackageView[]> {
    const rows: Row[] = await this.db.query(`${SELECT} WHERE deleted_at IS NULL ORDER BY lower(name)`);
    return rows.map(view);
  }

  async one(id: string): Promise<PackageView | null> {
    const rows: Row[] = await this.db.query(`${SELECT} WHERE id = $1 AND deleted_at IS NULL`, [id]);
    return rows[0] ? view(rows[0]) : null;
  }

  private values(dto: PackageDto): unknown[] {
    return [
      dto.name.trim(),
      dto.profileName,
      dto.price,
      dto.downloadMbps ?? null,
      dto.uploadMbps ?? null,
      dto.sharedUsers,
      dto.quotaMb ?? null,
      dto.uptimeHours ?? null,
      dto.macCookie,
      dto.macCookie ? (dto.macCookieDays ?? 30) : null,
      dto.notes?.trim() || null,
    ];
  }

  async create(dto: PackageDto, actorId: string | null, ip: string | null): Promise<PackageView> {
    try {
      const rows: Array<{ id: string }> = await this.db.query(
        `INSERT INTO card_packages (name, profile_name, price, download_mbps, upload_mbps, shared_users,
                                    quota_mb, uptime_hours, mac_cookie, mac_cookie_days, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        this.values(dto),
      );
      await this.audit.log(actorId, 'package_created', 'package', rows[0].id, ip, { name: dto.name.trim() });
      const created = await this.one(rows[0].id);
      if (!created) throw notFound();
      return created;
    } catch (e) {
      throw this.mapConflict(e);
    }
  }

  async update(id: string, dto: PackageDto, actorId: string | null, ip: string | null): Promise<PackageView> {
    if (!(await this.one(id))) throw notFound();
    try {
      await this.db.query(
        `UPDATE card_packages SET name = $2, profile_name = $3, price = $4, download_mbps = $5, upload_mbps = $6,
                shared_users = $7, quota_mb = $8, uptime_hours = $9, mac_cookie = $10, mac_cookie_days = $11,
                notes = $12, updated_at = now()
         WHERE id = $1`,
        [id, ...this.values(dto)],
      );
    } catch (e) {
      throw this.mapConflict(e);
    }
    await this.audit.log(actorId, 'package_updated', 'package', id, ip, { name: dto.name.trim() });
    const updated = await this.one(id);
    if (!updated) throw notFound();
    return updated;
  }

  async remove(id: string, actorId: string | null, ip: string | null): Promise<void> {
    const rows: Array<{ id: string }> = await this.db.query(
      `UPDATE card_packages SET deleted_at = now(), updated_at = now() WHERE id = $1 AND deleted_at IS NULL RETURNING id`,
      [id],
    );
    if (!rows[0]) throw notFound();
    await this.audit.log(actorId, 'package_deleted', 'package', id, ip);
  }

  // Writes the package to a router as a hotspot user profile.
  async sync(id: string, serverId: string, actorId: string | null, ip: string | null) {
    const p = await this.one(id);
    if (!p) throw notFound();
    const c = await this.servers.credsFor(serverId);
    let result: 'created' | 'updated';
    try {
      result = await this.hotspot.ensureProfile(c.host, c.port, c.user, c.password, {
        name: p.routerProfile,
        rateLimit: rateLimit(p.downloadMbps, p.uploadMbps),
        sharedUsers: p.sharedUsers,
        macCookie: p.macCookie,
        macCookieDays: p.macCookieDays,
      });
    } catch (e) {
      await this.audit.log(actorId, 'package_sync_failed', 'package', id, ip, { serverId });
      throw routerError(e);
    }
    await this.audit.log(actorId, 'package_synced', 'package', id, ip, { serverId, result });
    return { result, routerProfile: p.routerProfile };
  }

  private mapConflict(e: unknown): unknown {
    const d = (e as { driverError?: { code?: string; constraint?: string } }).driverError;
    if (d?.code === '23505') {
      if (d.constraint === 'uq_card_packages_name') {
        return new ConflictException({ code: 'PACKAGE_NAME_TAKEN', message: 'Package name already exists.' });
      }
      if (d.constraint === 'uq_card_packages_profile') {
        return new ConflictException({ code: 'PROFILE_NAME_TAKEN', message: 'Profile name already exists.' });
      }
    }
    return e;
  }
}