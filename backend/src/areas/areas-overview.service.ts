import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

export interface AreaOverview {
  id: string;
  name: string;
  isActive: boolean;
  userId: string | null;
  username: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  deviceCount: number;
  online: number;
  offline: number;
  unchecked: number;
  draft: number;
}

interface Row {
  id: string;
  name: string;
  is_active: boolean;
  created_at: string;
  user_id: string | null;
  username: string | null;
  last_login_at: string | null;
  device_count: string;
  online: string;
  offline: string;
  unchecked: string;
  draft: string;
}

@Injectable()
export class AreasOverviewService {
  constructor(private readonly db: DataSource) {}

  async list(): Promise<AreaOverview[]> {
    const rows: Row[] = await this.db.query(
      `SELECT a.id, a.name, a.is_active, a.created_at,
              u.id AS user_id, u.username, u.last_login_at,
              count(d.id) AS device_count,
              count(d.id) FILTER (WHERE NOT d.is_draft AND st.status = 'online') AS online,
              count(d.id) FILTER (WHERE NOT d.is_draft AND st.status = 'offline') AS offline,
              count(d.id) FILTER (WHERE NOT d.is_draft AND st.status IS NULL) AS unchecked,
              count(d.id) FILTER (WHERE d.is_draft) AS draft
       FROM areas a
       LEFT JOIN users u ON u.area_id = a.id AND u.deleted_at IS NULL
       LEFT JOIN devices d ON d.area_id = a.id AND d.deleted_at IS NULL
       LEFT JOIN device_status st ON st.device_id = d.id
       WHERE a.deleted_at IS NULL
       GROUP BY a.id, u.id
       ORDER BY lower(a.name)`,
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      isActive: r.is_active,
      userId: r.user_id,
      username: r.username,
      createdAt: r.created_at,
      lastLoginAt: r.last_login_at,
      deviceCount: Number(r.device_count),
      online: Number(r.online),
      offline: Number(r.offline),
      unchecked: Number(r.unchecked),
      draft: Number(r.draft),
    }));
  }
}