import { ForbiddenException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { SessionUser } from '../auth/auth.service';

export interface FieldSummary {
  areaName: string | null;
  total: number;
  online: number;
  offline: number;
  faults: number;
}

export interface FieldDevice {
  id: string;
  name: string;
  status: 'online' | 'offline' | 'unchecked' | 'draft';
  latencyMs: number | null;
  latitude: number;
  longitude: number;
  lastCheckAt: string | null;
}

// A technician only ever gets the numbers of their own village, and no technical detail:
// no IP, no server, no credentials. The area comes from the session, never from the request.
function areaOf(user: SessionUser): string {
  if (!user.areaId) throw new ForbiddenException({ code: 'NO_AREA', message: 'This account has no village.' });
  return user.areaId;
}

@Injectable()
export class FieldService {
  constructor(private readonly db: DataSource) {}

  async summary(user: SessionUser): Promise<FieldSummary> {
    const areaId = areaOf(user);
    const rows: Array<{ area_name: string | null; total: string; online: string; offline: string; faults: string }> =
      await this.db.query(
        `SELECT (SELECT name FROM areas WHERE id = $1) AS area_name,
                count(*) AS total,
                count(*) FILTER (WHERE st.status = 'online') AS online,
                count(*) FILTER (WHERE st.status = 'offline') AS offline,
                count(*) FILTER (WHERE st.status = 'offline'
                                 AND (st.last_online_at IS NULL OR st.last_online_at < now() - interval '1 hour')) AS faults
         FROM devices d
         LEFT JOIN device_status st ON st.device_id = d.id
         WHERE d.deleted_at IS NULL AND d.area_id = $1`,
        [areaId],
      );
    const r = rows[0];
    return {
      areaName: r.area_name,
      total: Number(r.total),
      online: Number(r.online),
      offline: Number(r.offline),
      faults: Number(r.faults),
    };
  }

  async devices(user: SessionUser): Promise<FieldDevice[]> {
    const areaId = areaOf(user);
    const rows: Array<{
      id: string;
      name: string;
      is_draft: boolean;
      latitude: number;
      longitude: number;
      status: string | null;
      latency_ms: number | null;
      last_check_at: string | null;
    }> = await this.db.query(
      `SELECT d.id, d.name, d.is_draft, d.latitude::float8 AS latitude, d.longitude::float8 AS longitude,
              st.status, st.latency_ms, st.last_check_at
       FROM devices d
       LEFT JOIN device_status st ON st.device_id = d.id
       WHERE d.deleted_at IS NULL AND d.area_id = $1
       ORDER BY lower(d.name)
       LIMIT 2000`,
      [areaId],
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      status: r.is_draft ? 'draft' : r.status === 'online' ? 'online' : r.status === 'offline' ? 'offline' : 'unchecked',
      latencyMs: r.latency_ms,
      latitude: r.latitude,
      longitude: r.longitude,
      lastCheckAt: r.last_check_at,
    }));
  }
}