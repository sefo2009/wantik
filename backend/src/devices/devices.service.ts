import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import type { SessionUser } from '../auth/auth.service';
import type {
  CreateDeviceDto,
  CreateDraftDto,
  ListDevicesQuery,
  UpdateDeviceDto,
  UpdateLocationDto,
} from './dto/devices.dto';

interface DeviceRow {
  id: string;
  name: string;
  identifier: string | null;
  ip_address: string | null;
  area_id: string;
  area_name: string;
  server_id: string | null;
  server_name: string | null;
  group_id: string | null;
  group_name: string | null;
  latitude: number;
  longitude: number;
  device_type: string | null;
  protocol: string;
  port: number;
  check_method: string;
  check_interval_sec: number;
  failure_threshold: number;
  monitoring_enabled: boolean;
  is_draft: boolean;
  notes: string | null;
  winbox_port: number;
  api_mode: string;
  api_port: number | null;
  routeros_version: string | null;
  board_name: string | null;
  router_identity: string | null;
  created_at: string;
  total?: string;
}

export interface FieldDeviceView {
  id: string;
  name: string;
  areaId: string;
  areaName: string;
  latitude: number;
  longitude: number;
  deviceType: string | null;
  isDraft: boolean;
  notes: string | null;
}

export interface AdminDeviceView extends FieldDeviceView {
  identifier: string | null;
  ipAddress: string | null;
  serverId: string | null;
  serverName: string | null;
  groupId: string | null;
  groupName: string | null;
  protocol: string;
  port: number;
  checkMethod: string;
  checkIntervalSec: number;
  failureThreshold: number;
  monitoringEnabled: boolean;
  winboxPort: number;
  apiMode: string;
  apiPort: number | null;
  routerosVersion: string | null;
  boardName: string | null;
  routerIdentity: string | null;
  createdAt: string;
}

export type DeviceView = FieldDeviceView | AdminDeviceView;

export interface DevicePage {
  items: DeviceView[];
  total: number;
  page: number;
  pageSize: number;
}

const COLS = `
  d.id, d.name, d.identifier, host(d.ip_address) AS ip_address, d.area_id, a.name AS area_name,
  d.server_id, s.name AS server_name, d.group_id, g.name AS group_name,
  d.latitude::float8 AS latitude, d.longitude::float8 AS longitude, d.device_type, d.protocol, d.port,
  d.check_method, d.check_interval_sec, d.failure_threshold, d.monitoring_enabled, d.is_draft, d.notes,
  d.winbox_port, d.api_mode, d.api_port, d.routeros_version, d.board_name, d.router_identity, d.created_at`;

const FROM = `
  FROM devices d
  JOIN areas a ON a.id = d.area_id
  LEFT JOIN servers s ON s.id = d.server_id AND s.deleted_at IS NULL
  LEFT JOIN device_groups g ON g.id = d.group_id AND g.deleted_at IS NULL`;

function fieldView(r: DeviceRow): FieldDeviceView {
  return {
    id: r.id,
    name: r.name,
    areaId: r.area_id,
    areaName: r.area_name,
    latitude: r.latitude,
    longitude: r.longitude,
    deviceType: r.device_type,
    isDraft: r.is_draft,
    notes: r.notes,
  };
}

function adminView(r: DeviceRow): AdminDeviceView {
  return {
    ...fieldView(r),
    identifier: r.identifier,
    ipAddress: r.ip_address,
    serverId: r.server_id,
    serverName: r.server_name,
    groupId: r.group_id,
    groupName: r.group_name,
    protocol: r.protocol,
    port: r.port,
    checkMethod: r.check_method,
    checkIntervalSec: r.check_interval_sec,
    failureThreshold: r.failure_threshold,
    monitoringEnabled: r.monitoring_enabled,
    winboxPort: r.winbox_port,
    apiMode: r.api_mode,
    apiPort: r.api_port,
    routerosVersion: r.routeros_version,
    boardName: r.board_name,
    routerIdentity: r.router_identity,
    createdAt: r.created_at,
  };
}

const notFound = () => new NotFoundException({ code: 'NOT_FOUND', message: 'Device not found.' });
const invalid = (code: string, message: string) => new UnprocessableEntityException({ code, message });

@Injectable()
export class DevicesService {
  constructor(
    private readonly db: DataSource,
    private readonly audit: AuditService,
  ) {}

  private present(user: SessionUser, r: DeviceRow): DeviceView {
    return user.role === 'admin' ? adminView(r) : fieldView(r);
  }

  private async row(id: string): Promise<DeviceRow | null> {
    const rows: DeviceRow[] = await this.db.query(
      `SELECT ${COLS} ${FROM} WHERE d.id = $1 AND d.deleted_at IS NULL`,
      [id],
    );
    return rows[0] ?? null;
  }

  private async visibleRow(user: SessionUser, id: string): Promise<DeviceRow> {
    const r = await this.row(id);
    if (!r) throw notFound();
    if (user.role === 'technician' && r.area_id !== user.areaId) throw notFound();
    return r;
  }

  async list(user: SessionUser, q: ListDevicesQuery): Promise<DevicePage> {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    if (user.role === 'technician' && !user.areaId) return { items: [], total: 0, page, pageSize };

    const areaFilter = user.role === 'technician' ? user.areaId : (q.areaId ?? null);
    const text = q.q?.trim();
    const pattern = text ? `%${text.replace(/[\\%_]/g, (m) => `\\${m}`)}%` : null;
    const admin = user.role === 'admin';

    const rows: DeviceRow[] = await this.db.query(
      `SELECT ${COLS}, count(*) OVER() AS total ${FROM}
       WHERE d.deleted_at IS NULL
         AND ($1::uuid IS NULL OR d.area_id = $1::uuid)
         AND ($2::uuid IS NULL OR d.server_id = $2::uuid)
         AND ($3::text IS NULL OR d.name ILIKE $3::text OR d.identifier ILIKE $3::text
              OR ($4::boolean AND host(d.ip_address) ILIKE $3::text))
       ORDER BY lower(d.name), d.id
       LIMIT $5 OFFSET $6`,
      [areaFilter, q.serverId ?? null, pattern, admin, pageSize, (page - 1) * pageSize],
    );
    return {
      items: rows.map((r) => this.present(user, r)),
      total: rows.length > 0 ? Number(rows[0].total) : 0,
      page,
      pageSize,
    };
  }

  async get(user: SessionUser, id: string): Promise<DeviceView> {
    return this.present(user, await this.visibleRow(user, id));
  }

  async create(dto: CreateDeviceDto, actor: SessionUser, ip: string | null): Promise<AdminDeviceView> {
    await this.checkRefs(dto.areaId, dto.serverId, dto.groupId);
    const apiMode = dto.apiMode ?? 'none';
    const apiPort = dto.apiPort ?? (apiMode === 'api' ? 8728 : apiMode === 'api-ssl' ? 8729 : null);
    try {
      const rows: Array<{ id: string }> = await this.db.query(
        `INSERT INTO devices
           (name, identifier, ip_address, area_id, server_id, group_id, latitude, longitude, device_type,
            protocol, port, check_method, check_interval_sec, failure_threshold, monitoring_enabled,
            is_draft, notes, winbox_port, api_mode, api_port, created_by, updated_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,false,$16,$17,$18,$19,$20,$20)
         RETURNING id`,
        [
          dto.name.trim(),
          dto.identifier ?? null,
          dto.ipAddress,
          dto.areaId,
          dto.serverId ?? null,
          dto.groupId ?? null,
          dto.latitude,
          dto.longitude,
          dto.deviceType?.trim() || null,
          dto.protocol ?? 'http',
          dto.port ?? 80,
          dto.checkMethod ?? 'icmp',
          dto.checkIntervalSec ?? 60,
          dto.failureThreshold ?? 3,
          dto.monitoringEnabled ?? true,
          dto.notes?.trim() || null,
          dto.winboxPort ?? 8291,
          apiMode,
          apiPort,
          actor.id,
        ],
      );
      await this.audit.log(actor.id, 'device_created', 'device', rows[0].id, ip, {
        name: dto.name.trim(),
        areaId: dto.areaId,
      });
      const created = await this.row(rows[0].id);
      if (!created) throw notFound();
      return adminView(created);
    } catch (e) {
      throw this.mapConflict(e);
    }
  }

  async createDraft(dto: CreateDraftDto, actor: SessionUser, ip: string | null): Promise<FieldDeviceView> {
    if (!actor.areaId) throw invalid('NO_AREA', 'Your account is not linked to an area.');
    const rows: Array<{ id: string }> = await this.db.query(
      `INSERT INTO devices (name, area_id, latitude, longitude, device_type, notes,
                            is_draft, monitoring_enabled, created_by, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,true,false,$7,$7) RETURNING id`,
      [dto.name.trim(), actor.areaId, dto.latitude, dto.longitude, dto.deviceType?.trim() || null, dto.notes?.trim() || null, actor.id],
    );
    await this.audit.log(actor.id, 'device_draft_created', 'device', rows[0].id, ip, { name: dto.name.trim() });
    const created = await this.row(rows[0].id);
    if (!created) throw notFound();
    return fieldView(created);
  }

  async update(id: string, dto: UpdateDeviceDto, actor: SessionUser, ip: string | null): Promise<AdminDeviceView> {
    const existing = await this.row(id);
    if (!existing) throw notFound();
    await this.checkRefs(dto.areaId, dto.serverId, dto.groupId, existing);

    const sets: string[] = [];
    const vals: unknown[] = [id];
    const set = (col: string, v: unknown) => {
      vals.push(v);
      sets.push(`${col} = $${vals.length}`);
    };
    if (dto.name !== undefined) set('name', dto.name.trim());
    if (dto.identifier !== undefined) set('identifier', dto.identifier);
    if (dto.areaId !== undefined) set('area_id', dto.areaId);
    if (dto.serverId !== undefined) set('server_id', dto.serverId);
    if (dto.groupId !== undefined) set('group_id', dto.groupId);
    if (dto.latitude !== undefined) set('latitude', dto.latitude);
    if (dto.longitude !== undefined) set('longitude', dto.longitude);
    if (dto.deviceType !== undefined) set('device_type', dto.deviceType?.trim() || null);
    if (dto.protocol !== undefined) set('protocol', dto.protocol);
    if (dto.port !== undefined) set('port', dto.port);
    if (dto.checkMethod !== undefined) set('check_method', dto.checkMethod);
    if (dto.checkIntervalSec !== undefined) set('check_interval_sec', dto.checkIntervalSec);
    if (dto.failureThreshold !== undefined) set('failure_threshold', dto.failureThreshold);
    if (dto.monitoringEnabled !== undefined) set('monitoring_enabled', dto.monitoringEnabled);
    if (dto.notes !== undefined) set('notes', dto.notes?.trim() || null);
    if (dto.winboxPort !== undefined) set('winbox_port', dto.winboxPort);
    if (dto.apiMode !== undefined) set('api_mode', dto.apiMode);
    if (dto.apiPort !== undefined) set('api_port', dto.apiPort);
    if (dto.ipAddress !== undefined) {
      set('ip_address', dto.ipAddress);
      sets.push('is_draft = false');
    }
    if (sets.length === 0) return adminView(existing);

    set('updated_by', actor.id);
    try {
      await this.db.query(`UPDATE devices SET ${sets.join(', ')}, updated_at = now() WHERE id = $1`, vals);
    } catch (e) {
      throw this.mapConflict(e);
    }
    await this.audit.log(actor.id, 'device_updated', 'device', id, ip, {
      fields: Object.keys(dto).filter((k) => (dto as Record<string, unknown>)[k] !== undefined),
    });
    const updated = await this.row(id);
    if (!updated) throw notFound();
    return adminView(updated);
  }

  async updateLocation(
    user: SessionUser,
    id: string,
    dto: UpdateLocationDto,
    ip: string | null,
  ): Promise<FieldDeviceView> {
    const existing = await this.visibleRow(user, id);
    const sets: string[] = [];
    const vals: unknown[] = [id];
    const set = (col: string, v: unknown) => {
      vals.push(v);
      sets.push(`${col} = $${vals.length}`);
    };
    if (dto.name !== undefined) set('name', dto.name.trim());
    if (dto.latitude !== undefined) set('latitude', dto.latitude);
    if (dto.longitude !== undefined) set('longitude', dto.longitude);
    if (dto.notes !== undefined) set('notes', dto.notes?.trim() || null);
    if (sets.length === 0) return fieldView(existing);

    set('updated_by', user.id);
    await this.db.query(`UPDATE devices SET ${sets.join(', ')}, updated_at = now() WHERE id = $1`, vals);
    await this.audit.log(user.id, 'device_location_updated', 'device', id, ip, {
      fields: Object.keys(dto).filter((k) => (dto as Record<string, unknown>)[k] !== undefined),
    });
    const updated = await this.row(id);
    if (!updated) throw notFound();
    return fieldView(updated);
  }

  async remove(id: string, actor: SessionUser, ip: string | null): Promise<void> {
    const rows: Array<{ id: string }> = await this.db.query(
      `UPDATE devices SET deleted_at = now(), updated_at = now(), updated_by = $2, monitoring_enabled = false
       WHERE id = $1 AND deleted_at IS NULL RETURNING id`,
      [id, actor.id],
    );
    if (!rows[0]) throw notFound();
    await this.audit.log(actor.id, 'device_deleted', 'device', id, ip);
  }

  private async checkRefs(
    areaId?: string,
    serverId?: string | null,
    groupId?: string | null,
    existing?: DeviceRow,
  ): Promise<void> {
    if (areaId) {
      const r = await this.db.query(`SELECT 1 FROM areas WHERE id = $1 AND deleted_at IS NULL`, [areaId]);
      if (r.length === 0) throw invalid('AREA_INVALID', 'Area does not exist.');
    }
    if (serverId) {
      const r = await this.db.query(`SELECT 1 FROM servers WHERE id = $1 AND deleted_at IS NULL`, [serverId]);
      if (r.length === 0) throw invalid('SERVER_INVALID', 'Server does not exist.');
    }
    if (groupId) {
      const g: Array<{ server_id: string | null }> = await this.db.query(
        `SELECT server_id FROM device_groups WHERE id = $1 AND deleted_at IS NULL`,
        [groupId],
      );
      if (g.length === 0) throw invalid('GROUP_INVALID', 'Group does not exist.');
      const effectiveServer = serverId !== undefined ? serverId : (existing?.server_id ?? null);
      if (g[0].server_id && effectiveServer && g[0].server_id !== effectiveServer) {
        throw invalid('GROUP_SERVER_MISMATCH', 'This group belongs to a different server.');
      }
    }
  }

  private mapConflict(e: unknown): unknown {
    const d = (e as { driverError?: { code?: string; constraint?: string } }).driverError;
    if (d?.code === '23505' && d.constraint === 'uq_devices_identifier') {
      return new ConflictException({ code: 'DEVICE_IDENTIFIER_TAKEN', message: 'Identifier already exists.' });
    }
    return e;
  }
}