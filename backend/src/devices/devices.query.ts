import { ConflictException, Injectable, UnprocessableEntityException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { isIPv4 } from 'net';
import { AuditService } from '../audit/audit.service';
import type { SessionUser } from '../auth/auth.service';
import type { DevicesQuery, ImportRowDto } from './dto/list-devices.dto';

interface Row {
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
  monitoring_enabled: boolean;
  notify_enabled: boolean;
  is_draft: boolean;
  notes: string | null;
  winbox_port: number;
  api_mode: string;
  api_port: number | null;
  status: string | null;
  last_check_at: string | null;
  latency_ms: number | null;
  total?: string;
}

const COLS = `
  d.id, d.name, d.identifier, host(d.ip_address) AS ip_address, d.area_id, a.name AS area_name,
  d.server_id, s.name AS server_name, d.group_id, g.name AS group_name,
  d.latitude::float8 AS latitude, d.longitude::float8 AS longitude, d.device_type, d.protocol, d.port,
  d.check_method, d.monitoring_enabled, d.notify_enabled, d.is_draft, d.notes, d.winbox_port,
  d.api_mode, d.api_port, st.status, st.last_check_at, st.latency_ms`;

const FROM = `
  FROM devices d
  JOIN areas a ON a.id = d.area_id
  LEFT JOIN servers s ON s.id = d.server_id AND s.deleted_at IS NULL
  LEFT JOIN device_groups g ON g.id = d.group_id AND g.deleted_at IS NULL
  LEFT JOIN device_status st ON st.device_id = d.id`;

// Whitelist: the sort key from the client never reaches SQL directly.
const SORTS: Record<string, string> = {
  name: 'lower(d.name)',
  ip: 'd.ip_address',
  protocol: 'd.protocol',
  server: 'lower(s.name)',
  group: 'lower(g.name)',
  area: 'lower(a.name)',
  notify: 'd.notify_enabled',
  lastCheck: 'st.last_check_at',
  status: `CASE WHEN d.is_draft THEN 3 WHEN st.status = 'online' THEN 0 WHEN st.status = 'offline' THEN 1 ELSE 2 END`,
};

type State = 'online' | 'offline' | 'unchecked' | 'draft';

const stateOf = (r: Row): State =>
  r.is_draft ? 'draft' : r.status === 'online' ? 'online' : r.status === 'offline' ? 'offline' : 'unchecked';

function fieldView(r: Row) {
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
    status: stateOf(r),
    lastCheckAt: r.last_check_at,
    latencyMs: r.latency_ms,
  };
}

function adminView(r: Row) {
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
    monitoringEnabled: r.monitoring_enabled,
    notifyEnabled: r.notify_enabled,
    winboxPort: r.winbox_port,
    apiMode: r.api_mode,
    apiPort: r.api_port,
  };
}

export type RowView = ReturnType<typeof fieldView> | ReturnType<typeof adminView>;

export interface RowsPage {
  items: RowView[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ImportIssue {
  row: number;
  field: string;
  code: string;
}

const EXPORT_HEADER = [
  'name', 'identifier', 'ip_address', 'area', 'server', 'device_type',
  'latitude', 'longitude', 'protocol', 'port', 'check_method', 'notes',
];

// Text cells that start with = + - @ are prefixed so Excel never runs them as formulas.
function csvCell(value: unknown, guard = true): string {
  let s = value === null || value === undefined ? '' : String(value);
  if (guard && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const num = (s?: string): number => {
  const t = (s ?? '').trim().replace(',', '.');
  return t === '' ? Number.NaN : Number(t);
};
const clean = (s?: string): string => (s ?? '').trim().replace(/^'(?=[=+\-@])/, '');

interface CleanRow {
  name: string;
  ip: string;
  areaId: string;
  serverId: string | null;
  lat: number;
  lng: number;
  type: string | null;
  protocol: string;
  port: number;
  method: string;
  identifier: string | null;
  notes: string | null;
}

@Injectable()
export class DevicesQueryService {
  constructor(
    private readonly db: DataSource,
    private readonly audit: AuditService,
  ) {}

  async list(user: SessionUser, q: DevicesQuery): Promise<RowsPage> {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 30;
    const tech = user.role === 'technician';
    if (tech && !user.areaId) return { items: [], total: 0, page, pageSize };

    const area = tech ? user.areaId : (q.areaId ?? null);
    const server = tech ? null : (q.serverId ?? null);
    const text = q.q?.trim();
    const pattern = text ? `%${text.replace(/[\\%_]/g, (m) => `\\${m}`)}%` : null;
    const order = SORTS[q.sort ?? 'name'];
    const dir = q.dir === 'desc' ? 'DESC' : 'ASC';

    const rows: Row[] = await this.db.query(
      `SELECT ${COLS}, count(*) OVER() AS total ${FROM}
       WHERE d.deleted_at IS NULL
         AND ($1::uuid IS NULL OR d.area_id = $1::uuid)
         AND ($2::uuid IS NULL OR d.server_id = $2::uuid)
         AND ($3::text IS NULL OR d.name ILIKE $3::text OR d.identifier ILIKE $3::text
              OR ($4::boolean AND host(d.ip_address) ILIKE $3::text))
         AND ($5::text IS NULL
              OR ($5::text = 'draft' AND d.is_draft)
              OR ($5::text = 'online' AND st.status = 'online')
              OR ($5::text = 'offline' AND st.status = 'offline')
              OR ($5::text = 'unchecked' AND st.status IS NULL AND NOT d.is_draft))
       ORDER BY ${order} ${dir} NULLS LAST, d.id
       LIMIT $6 OFFSET $7`,
      [area, server, pattern, !tech, q.status ?? null, pageSize, (page - 1) * pageSize],
    );
    return {
      items: rows.map((r) => (tech ? fieldView(r) : adminView(r))),
      total: rows.length > 0 ? Number(rows[0].total) : 0,
      page,
      pageSize,
    };
  }

  async setNotify(ids: string[], enabled: boolean, actor: SessionUser, ip: string | null): Promise<{ updated: number }> {
    const rows: Array<{ id: string }> = await this.db.query(
      `UPDATE devices SET notify_enabled = $2, updated_at = now(), updated_by = $3
       WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL RETURNING id`,
      [ids, enabled, actor.id],
    );
    await this.audit.log(actor.id, enabled ? 'devices_notify_on' : 'devices_notify_off', 'device', null, ip, {
      count: rows.length,
    });
    return { updated: rows.length };
  }

  async exportCsv(): Promise<string> {
    const rows: Array<Record<string, unknown>> = await this.db.query(
      `SELECT d.name, d.identifier, host(d.ip_address) AS ip, a.name AS area, s.name AS server,
              d.device_type, d.latitude::float8 AS lat, d.longitude::float8 AS lng,
              d.protocol, d.port, d.check_method, d.notes
       FROM devices d
       JOIN areas a ON a.id = d.area_id
       LEFT JOIN servers s ON s.id = d.server_id AND s.deleted_at IS NULL
       WHERE d.deleted_at IS NULL
       ORDER BY lower(a.name), lower(d.name)`,
    );
    const lines = rows.map((r) =>
      [
        csvCell(r.name), csvCell(r.identifier), csvCell(r.ip), csvCell(r.area), csvCell(r.server),
        csvCell(r.device_type), csvCell(r.lat, false), csvCell(r.lng, false), csvCell(r.protocol),
        csvCell(r.port, false), csvCell(r.check_method), csvCell(r.notes),
      ].join(','),
    );
    return `\uFEFF${[EXPORT_HEADER.join(','), ...lines].join('\r\n')}\r\n`;
  }

  async importRows(rows: ImportRowDto[], actor: SessionUser, ip: string | null): Promise<{ created: number }> {
    const [areas, servers]: [Array<{ id: string; k: string }>, Array<{ id: string; k: string }>] = await Promise.all([
      this.db.query(`SELECT id, lower(name) AS k FROM areas WHERE deleted_at IS NULL AND is_active`),
      this.db.query(`SELECT id, lower(name) AS k FROM servers WHERE deleted_at IS NULL`),
    ]);
    const areaMap = new Map(areas.map((a) => [a.k, a.id]));
    const serverMap = new Map(servers.map((s) => [s.k, s.id]));

    const errors: ImportIssue[] = [];
    const valid: CleanRow[] = [];
    const seen = new Set<string>();

    rows.forEach((r, i) => {
      const row = i + 2; // the header is row 1
      const bad = (field: string, code: string): void => {
        errors.push({ row, field, code });
      };

      const name = clean(r.name);
      if (name.length < 2 || name.length > 120) bad('name', 'NAME');

      const ipAddress = clean(r.ipAddress);
      if (!isIPv4(ipAddress)) bad('ip_address', 'IP');

      const areaId = areaMap.get(clean(r.area).toLowerCase());
      if (!areaId) bad('area', 'AREA');

      const serverName = clean(r.server);
      const serverId = serverName ? serverMap.get(serverName.toLowerCase()) : undefined;
      if (serverName && !serverId) bad('server', 'SERVER');

      const lat = num(r.latitude);
      const lng = num(r.longitude);
      if (!Number.isFinite(lat) || Math.abs(lat) > 90) bad('latitude', 'LATITUDE');
      if (!Number.isFinite(lng) || Math.abs(lng) > 180) bad('longitude', 'LONGITUDE');

      const protocol = (clean(r.protocol) || 'http').toLowerCase();
      if (protocol !== 'http' && protocol !== 'https') bad('protocol', 'PROTOCOL');

      const portText = clean(r.port);
      const port = portText ? Number(portText) : protocol === 'https' ? 443 : 80;
      if (!Number.isInteger(port) || port < 1 || port > 65535) bad('port', 'PORT');

      const method = (clean(r.checkMethod) || 'icmp').toLowerCase();
      if (!['icmp', 'tcp', 'http'].includes(method)) bad('check_method', 'METHOD');

      const identifier = clean(r.identifier);
      if (identifier) {
        if (!/^[A-Za-z0-9._-]{1,60}$/.test(identifier)) bad('identifier', 'IDENTIFIER');
        else if (seen.has(identifier.toLowerCase())) bad('identifier', 'DUP_IDENTIFIER');
        else seen.add(identifier.toLowerCase());
      }

      valid.push({
        name,
        ip: ipAddress,
        areaId: areaId ?? '',
        serverId: serverId ?? null,
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        type: clean(r.deviceType).slice(0, 40) || null,
        protocol,
        port,
        method,
        identifier: identifier || null,
        notes: clean(r.notes).slice(0, 1000) || null,
      });
    });

    if (errors.length > 0) {
      throw new UnprocessableEntityException({
        code: 'IMPORT_INVALID',
        errors: errors.slice(0, 50),
        total: errors.length,
      });
    }

    try {
      await this.db.transaction(async (m) => {
        for (const v of valid) {
          await m.query(
            `INSERT INTO devices
               (name, identifier, ip_address, area_id, server_id, latitude, longitude, device_type,
                protocol, port, check_method, notes, monitoring_enabled, is_draft, created_by, updated_by)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,true,false,$13,$13)`,
            [v.name, v.identifier, v.ip, v.areaId, v.serverId, v.lat, v.lng, v.type, v.protocol, v.port, v.method, v.notes, actor.id],
          );
        }
      });
    } catch (e) {
      const d = (e as { driverError?: { code?: string; constraint?: string } }).driverError;
      if (d?.code === '23505' && d.constraint === 'uq_devices_identifier') {
        throw new ConflictException({ code: 'DEVICE_IDENTIFIER_TAKEN', message: 'Identifier already exists.' });
      }
      throw e;
    }

    await this.audit.log(actor.id, 'devices_imported', 'device', null, ip, { count: valid.length });
    return { created: valid.length };
  }

  async removeMany(ids: string[], actor: SessionUser, ip: string | null): Promise<{ deleted: number }> {
    const rows: Array<{ id: string }> = await this.db.query(
      `UPDATE devices SET deleted_at = now(), updated_at = now(), updated_by = $2, monitoring_enabled = false
       WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL RETURNING id`,
      [ids, actor.id],
    );
    await this.audit.log(actor.id, 'devices_deleted', 'device', null, ip, { count: rows.length });
    return { deleted: rows.length };
  }
}