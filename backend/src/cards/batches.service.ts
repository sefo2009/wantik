import {
  ConflictException,
  HttpException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { randomInt } from 'crypto';
import { AuditService } from '../audit/audit.service';
import { CardServersService } from './card-servers.service';
import type { CreateBatchDto } from './dto/batches.dto';
import { HotspotService, routerError } from './hotspot.service';
import { HotspotUsersService } from './hotspot-users.service';
import type { UserRow, UserSpec } from './hotspot-users.service';
import { PackagesService, rateLimit } from './packages.service';

export interface BatchView {
  id: string;
  number: number;
  serverId: string;
  serverName: string;
  areaId: string | null;
  areaName: string | null;
  packageId: string;
  packageName: string;
  designId: string | null;
  cardType: string;
  usernameDigits: number;
  passwordDigits: number | null;
  price: number;
  total: number;
  status: string;
  unused: number;
  active: number;
  expired: number;
  unpushed: number;
  checkedAt: string | null;
  createdAt: string;
}

interface Row {
  id: string;
  number: string;
  server_id: string;
  server_name: string;
  area_id: string | null;
  area_name: string | null;
  package_id: string;
  package_name: string;
  design_id: string | null;
  card_type: string;
  username_digits: number;
  password_digits: number | null;
  price: number;
  total: number;
  status: string;
  unused: string;
  active: string;
  expired: string;
  unpushed: string;
  checked_at: string | null;
  created_at: string;
}

const notFound = () => new NotFoundException({ code: 'NOT_FOUND', message: 'Batch not found.' });
const invalid = (code: string, message: string) => new UnprocessableEntityException({ code, message });
const codeOf = (e: unknown): string =>
  e instanceof HttpException ? ((e.getResponse() as { code?: string }).code ?? 'ERROR') : 'ERROR';
const detailOf = (e: unknown): string | null =>
  e instanceof HttpException ? ((e.getResponse() as { detail?: string }).detail ?? null) : null;

const digits = (n: number, firstNonZero: boolean): string => {
  let s = '';
  for (let i = 0; i < n; i++) s += String(i === 0 && firstNonZero ? randomInt(1, 10) : randomInt(0, 10));
  return s;
};

// RouterOS times look like 1w2d3h4m5s or 1d02:03:04.
function seconds(t: string | undefined): number {
  if (!t) return 0;
  const clock = /^(?:(\d+)d)?(\d+):(\d+):(\d+)$/.exec(t);
  if (clock) return Number(clock[1] ?? 0) * 86400 + Number(clock[2]) * 3600 + Number(clock[3]) * 60 + Number(clock[4]);
  const mult: Record<string, number> = { w: 604800, d: 86400, h: 3600, m: 60, s: 1 };
  let total = 0;
  for (const m of t.matchAll(/(\d+)([wdhms])/g)) total += Number(m[1]) * mult[m[2]];
  return total;
}

const timeText = (hours: number | null): string | null => {
  if (!hours) return null;
  const d = Math.floor(hours / 24);
  const h = hours % 24;
  return `${d ? `${d}d` : ''}${h ? `${h}h` : ''}`;
};

const SELECT = `
  SELECT b.id, b.number, b.server_id, s.name AS server_name, b.area_id, a.name AS area_name,
         b.package_id, p.name AS package_name, b.design_id, b.card_type, b.username_digits, b.password_digits,
         b.price::float8 AS price, b.total, b.status, b.created_at,
         count(c.id) FILTER (WHERE c.state = 'unused') AS unused,
         count(c.id) FILTER (WHERE c.state = 'used') AS active,
         count(c.id) FILTER (WHERE c.state = 'expired') AS expired,
         count(c.id) FILTER (WHERE NOT c.pushed) AS unpushed,
         max(c.checked_at) AS checked_at
  FROM card_batches b
  JOIN servers s ON s.id = b.server_id
  LEFT JOIN areas a ON a.id = b.area_id
  JOIN card_packages p ON p.id = b.package_id
  LEFT JOIN cards c ON c.batch_id = b.id`;

const view = (r: Row): BatchView => ({
  id: r.id,
  number: Number(r.number),
  serverId: r.server_id,
  serverName: r.server_name,
  areaId: r.area_id,
  areaName: r.area_name,
  packageId: r.package_id,
  packageName: r.package_name,
  designId: r.design_id,
  cardType: r.card_type,
  usernameDigits: r.username_digits,
  passwordDigits: r.password_digits,
  price: r.price,
  total: r.total,
  status: r.status,
  unused: Number(r.unused),
  active: Number(r.active),
  expired: Number(r.expired),
  unpushed: Number(r.unpushed),
  checkedAt: r.checked_at,
  createdAt: r.created_at,
});

@Injectable()
export class BatchesService {
  private readonly running = new Set<string>();

  constructor(
    private readonly db: DataSource,
    private readonly audit: AuditService,
    private readonly servers: CardServersService,
    private readonly packages: PackagesService,
    private readonly hotspot: HotspotService,
    private readonly users: HotspotUsersService,
  ) {}

  async list(): Promise<BatchView[]> {
    const rows: Row[] = await this.db.query(
      `${SELECT} GROUP BY b.id, s.name, a.name, p.name ORDER BY b.number DESC LIMIT 500`,
    );
    return rows.map(view);
  }

  private async one(id: string): Promise<{ id: string; number: string; server_id: string; package_id: string; card_type: string } | null> {
    const rows = await this.db.query(
      `SELECT id, number, server_id, package_id, card_type FROM card_batches WHERE id = $1`,
      [id],
    );
    return rows[0] ?? null;
  }

  private async freshUsernames(serverId: string, count: number, len: number): Promise<string[]> {
    const out = new Set<string>();
    for (let attempt = 0; attempt < 6 && out.size < count; attempt++) {
      const cand = new Set<string>();
      while (cand.size < count - out.size) {
        const u = digits(len, true);
        if (!out.has(u)) cand.add(u);
      }
      const taken: Array<{ username: string }> = await this.db.query(
        `SELECT username FROM cards WHERE server_id = $1 AND username = ANY($2::text[])`,
        [serverId, [...cand]],
      );
      const used = new Set(taken.map((t) => t.username));
      cand.forEach((u) => {
        if (!used.has(u)) out.add(u);
      });
    }
    if (out.size < count) throw invalid('GENERATE_FAILED', 'Could not generate enough unique cards.');
    return [...out];
  }

  async create(dto: CreateBatchDto, actorId: string | null, ip: string | null) {
    const pkg = await this.packages.one(dto.packageId);
    if (!pkg) throw invalid('PACKAGE_MISSING', 'Package does not exist.');
    await this.servers.credsFor(dto.serverId);
    if (dto.areaId) {
      const a = await this.db.query(`SELECT 1 FROM areas WHERE id = $1 AND deleted_at IS NULL`, [dto.areaId]);
      if (a.length === 0) throw invalid('AREA_INVALID', 'Area does not exist.');
    }
    if (dto.designId) {
      const d = await this.db.query(`SELECT 1 FROM card_designs WHERE id = $1 AND deleted_at IS NULL`, [dto.designId]);
      if (d.length === 0) throw invalid('DESIGN_INVALID', 'Design does not exist.');
    }
    const userPass = dto.cardType === 'userpass';
    if (userPass && !dto.passwordDigits) throw invalid('PASSWORD_DIGITS', 'Choose the password length.');

    const names = await this.freshUsernames(dto.serverId, dto.count, dto.usernameDigits);
    const passes = names.map(() => (userPass ? digits(dto.passwordDigits ?? 4, false) : null));
    const serials = names.map((_n, i) => i + 1);

    let batchId = '';
    let number = 0;
    try {
      await this.db.transaction(async (m) => {
        const b: Array<{ id: string; number: string }> = await m.query(
          `INSERT INTO card_batches (server_id, area_id, package_id, design_id, card_type, username_digits,
                                     password_digits, price, total, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id, number`,
          [
            dto.serverId,
            dto.areaId ?? null,
            dto.packageId,
            dto.designId ?? null,
            dto.cardType,
            dto.usernameDigits,
            userPass ? dto.passwordDigits : null,
            dto.price ?? pkg.price,
            dto.count,
            actorId,
          ],
        );
        batchId = b[0].id;
        number = Number(b[0].number);
        await m.query(
          `INSERT INTO cards (batch_id, server_id, serial, username, password)
           SELECT $1::uuid, $2::uuid, t.s, t.u, t.p FROM unnest($3::int[], $4::text[], $5::text[]) AS t(s, u, p)`,
          [batchId, dto.serverId, serials, names, passes],
        );
      });
    } catch (e) {
      const d = (e as { driverError?: { code?: string } }).driverError;
      if (d?.code === '23505') throw new ConflictException({ code: 'GENERATE_FAILED', message: 'Duplicate card numbers, try again.' });
      throw e;
    }
    await this.audit.log(actorId, 'card_batch_created', 'card_batch', batchId, ip, { number, count: dto.count });

    let pushError: string | null = null;
    let pushDetail: string | null = null;
    try {
      await this.push(batchId, actorId, ip);
    } catch (e) {
      pushError = codeOf(e);
      pushDetail = detailOf(e);
    }
    const written: Array<{ n: string }> = await this.db.query(
      `SELECT count(*) AS n FROM cards WHERE batch_id = $1 AND pushed`,
      [batchId],
    );
    const pushed = Number(written[0].n);
    const status = pushError ? 'partial' : 'ready';
    return { id: batchId, number, total: dto.count, pushed, status, pushError, pushDetail };
  }

  // Writes the cards that are not on the router yet. Safe to run again after a failure.
  async push(id: string, actorId: string | null, ip: string | null): Promise<{ pushed: number; remaining: number }> {
    const b = await this.one(id);
    if (!b) throw notFound();
    if (this.running.has(id)) throw new ConflictException({ code: 'BATCH_BUSY', message: 'This batch is being written.' });
    this.running.add(id);
    let pushed = 0;
    try {
      const pkg = await this.packages.one(b.package_id);
      if (!pkg) throw invalid('PACKAGE_MISSING', 'Package does not exist.');
      const creds = await this.servers.credsFor(b.server_id);
      const todo: Array<{ id: string; username: string; password: string | null }> = await this.db.query(
        `SELECT id, username, password FROM cards WHERE batch_id = $1 AND NOT pushed ORDER BY serial`,
        [id],
      );
      if (todo.length > 0) {
        try {
          await this.hotspot.ensureProfile(creds.host, creds.port, creds.user, creds.password, {
            name: pkg.routerProfile,
            rateLimit: rateLimit(pkg.downloadMbps, pkg.uploadMbps),
            sharedUsers: pkg.sharedUsers,
            macCookie: pkg.macCookie,
            macCookieDays: pkg.macCookieDays,
          });
        } catch (e) {
          throw routerError(e);
        }
        const specs: UserSpec[] = todo.map((c) => ({
          id: Number(c.id),
          name: c.username,
          password: b.card_type === 'useronly' ? null : c.password,
          profile: pkg.routerProfile,
          comment: `wt-b${b.number}`,
          limitUptime: timeText(pkg.uptimeHours),
          limitBytes: pkg.quotaMb ? pkg.quotaMb * 1024 * 1024 : null,
        }));
        await this.users.addUsers(creds, specs, async (ids) => {
          pushed += ids.length;
          await this.db.query(`UPDATE cards SET pushed = true WHERE id = ANY($1::bigint[])`, [ids]);
        });
      }
      await this.audit.log(actorId, 'card_batch_pushed', 'card_batch', id, ip, { pushed });
      return { pushed, remaining: 0 };
    } finally {
      await this.db
        .query(
          `UPDATE card_batches SET status = CASE WHEN EXISTS (SELECT 1 FROM cards WHERE batch_id = $1 AND NOT pushed)
                  THEN 'partial' ELSE 'ready' END WHERE id = $1`,
          [id],
        )
        .catch(() => undefined);
      this.running.delete(id);
    }
  }

  // Reads the cards from the routers and records which are unused, active (started) or expired.
  async refresh(batchId: string | undefined, actorId: string | null, ip: string | null) {
    const rows: Array<{ id: string; number: string; server_id: string }> = await this.db.query(
      `SELECT b.id, b.number, b.server_id FROM card_batches b
       WHERE ($1::uuid IS NULL OR b.id = $1::uuid)
         AND EXISTS (SELECT 1 FROM cards c WHERE c.batch_id = b.id AND c.pushed)
       ORDER BY b.server_id`,
      [batchId ?? null],
    );
    const byServer = new Map<string, typeof rows>();
    rows.forEach((r) => byServer.set(r.server_id, [...(byServer.get(r.server_id) ?? []), r]));

    let updated = 0;
    let failed = 0;
    for (const [serverId, list] of byServer) {
      let data: Record<string, UserRow[]>;
      try {
        const creds = await this.servers.credsFor(serverId);
        data = await this.users.readByComment(creds, list.map((b) => `wt-b${b.number}`));
      } catch {
        failed += list.length;
        continue;
      }
      for (const b of list) {
        const users = data[`wt-b${b.number}`] ?? [];
        const names: string[] = [];
        const states: string[] = [];
        const bytes: number[] = [];
        const uptimes: number[] = [];
        for (const u of users) {
          const limitSec = seconds(u['limit-uptime']);
          const limitBytes = Number(u['limit-bytes-total']) || 0;
          const upSec = seconds(u.uptime);
          const used = (Number(u['bytes-in']) || 0) + (Number(u['bytes-out']) || 0);
          const expired = (limitSec > 0 && upSec >= limitSec) || (limitBytes > 0 && used >= limitBytes);
          names.push(u.name);
          states.push(expired ? 'expired' : upSec > 0 || used > 0 ? 'used' : 'unused');
          bytes.push(used);
          uptimes.push(upSec);
        }
        if (names.length > 0) {
          await this.db.query(
            `UPDATE cards c SET state = t.s, used_bytes = t.b, uptime_sec = t.u, checked_at = now()
             FROM unnest($1::text[], $2::text[], $3::bigint[], $4::int[]) AS t(n, s, b, u)
             WHERE c.batch_id = $5 AND c.username = t.n`,
            [names, states, bytes, uptimes, b.id],
          );
        }
        updated++;
      }
    }
    await this.audit.log(actorId, 'card_batches_refreshed', 'card_batch', null, ip, { updated, failed });
    return { updated, failed };
  }

  // The numbers of one batch, used by the print page.
  async cards(id: string) {
    const info: Array<{ number: string; price: number; design_id: string | null; card_type: string }> = await this.db.query(
      `SELECT number, price::float8 AS price, design_id, card_type FROM card_batches WHERE id = $1`,
      [id],
    );
    if (!info[0]) throw notFound();
    const rows: Array<{ serial: number; username: string; password: string | null }> = await this.db.query(
      `SELECT serial, username, password FROM cards WHERE batch_id = $1 ORDER BY serial`,
      [id],
    );
    return {
      number: Number(info[0].number),
      price: info[0].price,
      designId: info[0].design_id,
      cardType: info[0].card_type,
      cards: rows,
    };
  }

  async exportCsv(id: string): Promise<{ filename: string; csv: string }> {
    const b = await this.one(id);
    if (!b) throw notFound();
    const rows: Array<{ serial: number; username: string; password: string | null }> = await this.db.query(
      `SELECT serial, username, password FROM cards WHERE batch_id = $1 ORDER BY serial`,
      [id],
    );
    const lines = rows.map((r) => `${r.serial},${r.username},${r.password ?? ''}`);
    return { filename: `wantik-cards-B${b.number}.csv`, csv: `\uFEFF${['serial,username,password', ...lines].join('\r\n')}\r\n` };
  }

  async remove(id: string, removeFromRouter: boolean, actorId: string | null, ip: string | null): Promise<void> {
    const b = await this.one(id);
    if (!b) throw notFound();
    if (removeFromRouter) {
      const creds = await this.servers.credsFor(b.server_id);
      await this.users.removeByComment(creds, `wt-b${b.number}`);
    }
    await this.db.query(`DELETE FROM card_batches WHERE id = $1`, [id]);
    await this.audit.log(actorId, 'card_batch_deleted', 'card_batch', id, ip, { removeFromRouter });
  }
}