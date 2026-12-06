import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import type { SessionUser } from '../auth/auth.service';
import { CheckerService, mapLimit } from './checker.service';
import type { CheckResult } from './checker.service';
import type { CheckDto } from './dto/list-devices.dto';
import type { EventsQuery } from './dto/monitor.dto';

type Status = 'online' | 'offline';

interface Target {
  id: string;
  ip: string;
  method: string;
  port: number;
  protocol: string;
  threshold: number;
}

export interface Outcome {
  id: string;
  status: Status;
  latencyMs: number | null;
  error: string | null;
}

interface EventRow {
  id: string;
  status: Status;
  latency_ms: number | null;
  error: string | null;
  at: string;
  device_id: string;
  name: string;
  ip: string | null;
  server_name: string | null;
  area_name: string;
  total: string;
}

const TICK_MS = 15_000;
const DUE_LIMIT = 300;
const CONCURRENCY = 20;

const SELECT_TARGET = `
  SELECT d.id, host(d.ip_address) AS ip, d.check_method AS method, d.port, d.protocol,
         d.failure_threshold AS threshold
  FROM devices d`;

// Whitelist: the sort key from the client never reaches SQL directly.
const EVENT_ORDER: Record<string, string> = {
  time: 'e.created_at',
  name: 'lower(d.name)',
  ip: 'd.ip_address',
  server: 'lower(s.name)',
  status: 'e.status',
};

@Injectable()
export class MonitorService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(MonitorService.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private busy = false;

  constructor(
    private readonly db: DataSource,
    private readonly audit: AuditService,
    private readonly checker: CheckerService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit(): void {
    if (this.config.get<string>('MONITOR_AUTO') === 'false') {
      this.log.warn('Automatic monitoring is disabled (MONITOR_AUTO=false).');
      return;
    }
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.timer.unref();
    this.log.log('Automatic monitoring started.');
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  // Checks every device whose own interval has passed. A failure only turns a device
  // offline after "failure_threshold" failures in a row, so one lost packet raises no alarm.
  private async tick(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const due: Target[] = await this.db.query(
        `${SELECT_TARGET}
         LEFT JOIN device_status st ON st.device_id = d.id
         WHERE d.deleted_at IS NULL AND NOT d.is_draft AND d.monitoring_enabled
           AND d.ip_address IS NOT NULL
           AND (st.last_check_at IS NULL
                OR st.last_check_at < now() - make_interval(secs => d.check_interval_sec))
         ORDER BY st.last_check_at NULLS FIRST
         LIMIT ${DUE_LIMIT}`,
      );
      if (due.length > 0) await this.run(due, false);
    } catch (e) {
      this.log.error(`Monitoring cycle failed: ${e instanceof Error ? e.message : 'unknown error'}`);
    } finally {
      this.busy = false;
    }
  }

  private async run(targets: Target[], force: boolean): Promise<Outcome[]> {
    return mapLimit(targets, CONCURRENCY, async (t) => {
      const r = await this.checker.run(t);
      const status = await this.record(t, r, force);
      return { id: t.id, status, latencyMs: r.latencyMs, error: r.error };
    });
  }

  private record(t: Target, r: CheckResult, force: boolean): Promise<Status> {
    return this.db.transaction(async (m) => {
      const prev: Array<{ status: Status; consecutive_failures: number }> = await m.query(
        `SELECT status, consecutive_failures FROM device_status WHERE device_id = $1 FOR UPDATE`,
        [t.id],
      );
      const before = prev[0];
      const failures = r.ok ? 0 : (before?.consecutive_failures ?? 0) + 1;
      const threshold = force ? 1 : t.threshold;
      const next: Status = r.ok ? 'online' : before?.status === 'online' && failures < threshold ? 'online' : 'offline';

      await m.query(
        `INSERT INTO device_status
           (device_id, status, method, last_check_at, last_online_at, latency_ms, consecutive_failures, last_error)
         VALUES ($1, $2::text, $3::text, now(), CASE WHEN $4::boolean THEN now() END, $5, $6, $7)
         ON CONFLICT (device_id) DO UPDATE SET
           status = EXCLUDED.status,
           method = EXCLUDED.method,
           last_check_at = now(),
           last_online_at = CASE WHEN $4::boolean THEN now() ELSE device_status.last_online_at END,
           latency_ms = EXCLUDED.latency_ms,
           consecutive_failures = EXCLUDED.consecutive_failures,
           last_error = EXCLUDED.last_error`,
        [t.id, next, t.method, r.ok, r.latencyMs, failures, r.error],
      );

      if (before?.status !== next) {
        await m.query(
          `INSERT INTO device_events (device_id, status, latency_ms, error) VALUES ($1, $2, $3, $4)`,
          [t.id, next, r.latencyMs, r.error],
        );
      }
            if (before?.status !== next && (before !== undefined || next === 'offline')) {
        await m.query(
          `INSERT INTO notifications (kind, severity, title, ref_type, ref_id)
           SELECT $2::text, $3::text, d.name, 'device', d.id::text
           FROM devices d WHERE d.id = $1 AND d.notify_enabled`,
          [t.id, next === 'online' ? 'device_online' : 'device_offline', next === 'online' ? 'info' : 'critical'],
        );
      }
      return next;
    });
  }

  // Manual check from the Devices page: the answer is shown immediately (threshold 1).
  async checkNow(dto: CheckDto, actor: SessionUser, ip: string | null) {
    const batch = dto.batch ?? 50;
    const where = `WHERE d.deleted_at IS NULL AND NOT d.is_draft AND d.ip_address IS NOT NULL`;
    let targets: Target[];
    let nextAfter: string | null = null;
    let total: number | null = null;

    if (dto.ids) {
      targets = await this.db.query(`${SELECT_TARGET} ${where} AND d.id = ANY($1::uuid[])`, [dto.ids]);
    } else {
      targets = await this.db.query(
        `${SELECT_TARGET} ${where} AND ($1::uuid IS NULL OR d.id > $1::uuid) ORDER BY d.id LIMIT $2`,
        [dto.afterId ?? null, batch],
      );
      nextAfter = targets.length === batch ? targets[targets.length - 1].id : null;
      const count: Array<{ n: string }> = await this.db.query(
        `SELECT count(*) AS n FROM devices d ${where}`,
      );
      total = Number(count[0].n);
    }

    const results = await this.run(targets, true);
    await this.audit.log(actor.id, 'devices_checked', 'device', null, ip, { count: results.length });
    return { checked: results.length, total, nextAfter, results };
  }

  async listEvents(q: EventsQuery) {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 30;
    const text = q.q?.trim();
    const pattern = text ? `%${text.replace(/[\\%_]/g, (m) => `\\${m}`)}%` : null;
    const order = EVENT_ORDER[q.sort ?? 'time'];
    const dir = q.dir === 'asc' ? 'ASC' : 'DESC';

    const rows: EventRow[] = await this.db.query(
      `SELECT e.id, e.status, e.latency_ms, e.error, e.created_at AS at,
              d.id AS device_id, d.name, host(d.ip_address) AS ip,
              s.name AS server_name, a.name AS area_name, count(*) OVER() AS total
       FROM device_events e
       JOIN devices d ON d.id = e.device_id AND d.deleted_at IS NULL
       JOIN areas a ON a.id = d.area_id
       LEFT JOIN servers s ON s.id = d.server_id AND s.deleted_at IS NULL
       WHERE ($1::text IS NULL OR e.status = $1::text)
         AND ($2::text IS NULL OR d.name ILIKE $2::text OR host(d.ip_address) ILIKE $2::text)
       ORDER BY ${order} ${dir} NULLS LAST, e.id DESC
       LIMIT $3 OFFSET $4`,
      [q.status ?? null, pattern, pageSize, (page - 1) * pageSize],
    );

    return {
      items: rows.map((r) => ({
        id: r.id,
        status: r.status,
        latencyMs: r.latency_ms,
        error: r.error,
        at: r.at,
        deviceId: r.device_id,
        name: r.name,
        ip: r.ip,
        serverName: r.server_name,
        areaName: r.area_name,
      })),
      total: rows.length > 0 ? Number(rows[0].total) : 0,
      page,
      pageSize,
    };
  }
}