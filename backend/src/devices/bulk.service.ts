import { ConflictException, Injectable, UnprocessableEntityException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import type { SessionUser } from '../auth/auth.service';
import type { BulkDevicesDto } from '../dto/bulk.dto';

const MAX = 500;
const STEP = 0.00015; // about 17 metres, so pins do not sit on top of each other

const toInt = (ip: string): number => ip.split('.').reduce((a, p) => a * 256 + Number(p), 0);
const toIp = (n: number): string =>
  [Math.floor(n / 16777216) % 256, Math.floor(n / 65536) % 256, Math.floor(n / 256) % 256, n % 256].join('.');
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const invalid = (code: string, message: string) => new UnprocessableEntityException({ code, message });

export interface BulkResult {
  created: number;
  skipped: number;
  firstIp: string;
  lastIp: string;
}

@Injectable()
export class BulkService {
  constructor(
    private readonly db: DataSource,
    private readonly audit: AuditService,
  ) {}

  async create(dto: BulkDevicesDto, actor: SessionUser, ip: string | null): Promise<BulkResult> {
    const start = toInt(dto.startIp);
    const end = toInt(dto.endIp);
    if (end < start) throw invalid('RANGE_ORDER', 'The last IP must come after the first IP.');
    const count = end - start + 1;
    if (count > MAX) throw invalid('RANGE_TOO_LARGE', `A batch can hold at most ${MAX} devices.`);

    const area = await this.db.query(`SELECT 1 FROM areas WHERE id = $1 AND deleted_at IS NULL AND is_active`, [dto.areaId]);
    if (area.length === 0) throw invalid('AREA_INVALID', 'Area does not exist.');
    if (dto.serverId) {
      const s = await this.db.query(`SELECT 1 FROM servers WHERE id = $1 AND deleted_at IS NULL`, [dto.serverId]);
      if (s.length === 0) throw invalid('SERVER_INVALID', 'Server does not exist.');
    }
    if (dto.groupId) {
      const g: Array<{ server_id: string | null }> = await this.db.query(
        `SELECT server_id FROM device_groups WHERE id = $1 AND deleted_at IS NULL`,
        [dto.groupId],
      );
      if (g.length === 0) throw invalid('GROUP_INVALID', 'Group does not exist.');
      if (g[0].server_id && dto.serverId && g[0].server_id !== dto.serverId) {
        throw invalid('GROUP_SERVER_MISMATCH', 'This group belongs to a different server.');
      }
    }

    const ips = Array.from({ length: count }, (_v, i) => toIp(start + i));
    const existing: Array<{ ip: string }> = await this.db.query(
      `SELECT host(ip_address) AS ip FROM devices WHERE deleted_at IS NULL AND ip_address = ANY($1::inet[])`,
      [ips],
    );
    const taken = new Set(existing.map((r) => r.ip));

    const side = Math.ceil(Math.sqrt(count));
    const names: string[] = [];
    const list: string[] = [];
    const lats: number[] = [];
    const lngs: number[] = [];
    ips.forEach((addr, i) => {
      if (taken.has(addr)) return;
      const row = Math.floor(i / side);
      const col = i % side;
      names.push(`${dto.namePrefix.trim()} ${dto.startNumber + i}`);
      list.push(addr);
      lats.push(Number(clamp(dto.latitude + (row - (side - 1) / 2) * STEP, -90, 90).toFixed(6)));
      lngs.push(Number(clamp(dto.longitude + (col - (side - 1) / 2) * STEP, -180, 180).toFixed(6)));
    });

    if (list.length === 0) throw new ConflictException({ code: 'ALL_EXIST', message: 'All these IP addresses already exist.' });

    await this.db.query(
      `INSERT INTO devices
         (name, ip_address, area_id, server_id, group_id, latitude, longitude, device_type, protocol, port,
          check_method, monitoring_enabled, is_draft, created_by, updated_by)
       SELECT t.n, t.i::inet, $1::uuid, $2::uuid, $3::uuid, t.la, t.lo, $4::text, $5::text, $6::int,
              $7::text, true, false, $8::uuid, $8::uuid
       FROM unnest($9::text[], $10::text[], $11::float8[], $12::float8[]) AS t(n, i, la, lo)`,
      [
        dto.areaId,
        dto.serverId ?? null,
        dto.groupId ?? null,
        dto.deviceType?.trim() || null,
        dto.protocol ?? 'http',
        dto.port ?? 80,
        dto.checkMethod ?? 'icmp',
        actor.id,
        names,
        list,
        lats,
        lngs,
      ],
    );

    await this.audit.log(actor.id, 'devices_bulk_created', 'device', null, ip, {
      created: list.length,
      skipped: taken.size,
      range: `${ips[0]} - ${ips[ips.length - 1]}`,
    });
    return { created: list.length, skipped: taken.size, firstIp: ips[0], lastIp: ips[ips.length - 1] };
  }
}