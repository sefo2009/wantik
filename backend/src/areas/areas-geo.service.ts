import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import type { SessionUser } from '../auth/auth.service';

export interface AreaGeo {
  id: string;
  name: string;
  centerLat: number | null;
  centerLng: number | null;
  zoom: number;
}

interface Row {
  id: string;
  name: string;
  center_lat: number | null;
  center_lng: number | null;
  zoom: number;
  needs: boolean;
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

@Injectable()
export class AreasGeoService {
  private readonly log = new Logger(AreasGeoService.name);
  private busy = false;

  constructor(
    private readonly db: DataSource,
    private readonly audit: AuditService,
  ) {}

  // Administrators see every village. A technician only sees the village of their own account.
  async list(user: SessionUser): Promise<AreaGeo[]> {
    if (user.role !== 'admin' && !user.areaId) return [];
    await this.locateMissing();
    const rows: Row[] = await this.db.query(
      `SELECT id, name, center_lat::float8 AS center_lat, center_lng::float8 AS center_lng, zoom, false AS needs
       FROM areas
       WHERE deleted_at IS NULL AND ($1::boolean OR id = $2::uuid)
       ORDER BY lower(name)`,
      [user.role === 'admin', user.areaId ?? null],
    );
    return rows.map((r) => ({ id: r.id, name: r.name, centerLat: r.center_lat, centerLng: r.center_lng, zoom: r.zoom }));
  }

  // New villages are placed automatically from their name, a few at a time, once a day at most per village.
  private async locateMissing(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const todo: Array<{ id: string; name: string }> = await this.db.query(
        `SELECT id, name FROM areas
         WHERE deleted_at IS NULL AND center_lat IS NULL
           AND (geo_tried_at IS NULL OR geo_tried_at < now() - interval '1 day')
         ORDER BY created_at LIMIT 3`,
      );
      for (let i = 0; i < todo.length; i++) {
        if (i > 0) await sleep(1100);
        const p = await this.geocode(todo[i].name);
        await this.db.query(
          `UPDATE areas SET center_lat = $2, center_lng = $3, geo_tried_at = now() WHERE id = $1`,
          [todo[i].id, p?.lat ?? null, p?.lng ?? null],
        );
      }
    } catch (e) {
      this.log.warn(`Locating villages failed: ${e instanceof Error ? e.message : 'unknown error'}`);
    } finally {
      this.busy = false;
    }
  }

  private async geocode(name: string): Promise<{ lat: number; lng: number } | null> {
    try {
      const url =
        'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=eg&accept-language=ar&q=' +
        encodeURIComponent(name);
      const res = await fetch(url, {
        headers: { 'User-Agent': 'WANTIK/1.0 (network monitoring)' },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as Array<{ lat?: string; lon?: string }>;
      const lat = Number(json[0]?.lat);
      const lng = Number(json[0]?.lon);
      return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
    } catch {
      return null;
    }
  }

  async save(id: string, lat: number, lng: number, zoom: number, actorId: string | null, ip: string | null) {
    const rows: Array<{ id: string }> = await this.db.query(
      `UPDATE areas SET center_lat = $2, center_lng = $3, zoom = $4, geo_tried_at = now()
       WHERE id = $1 AND deleted_at IS NULL RETURNING id`,
      [id, lat, lng, zoom],
    );
    if (!rows[0]) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Village not found.' });
    await this.audit.log(actorId, 'area_view_saved', 'area', id, ip, { lat, lng, zoom });
    return { ok: true as const };
  }
}