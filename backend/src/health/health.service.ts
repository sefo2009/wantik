import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client as FtpClient } from 'basic-ftp';
import { RouterOSAPI } from 'node-routeros';
import { DataSource } from 'typeorm';
import { CryptoService } from '../crypto/crypto.service';
import { CheckerService } from '../devices/checker.service';

export type Level = 'ok' | 'warn' | 'fail';

export interface HealthItem {
  key: string;
  level: Level;
  info?: string;
}

const TABLES = [
  'users', 'sessions', 'audit_logs', 'areas', 'servers', 'device_groups', 'devices', 'device_status',
  'device_events', 'notifications', 'telegram_settings', 'server_credentials', 'server_write_credentials',
  'server_backup_settings', 'server_backups', 'card_packages', 'card_designs', 'card_batches', 'cards',
  'support_messages', 'dishes',
];
const COLUMNS = ['devices.notify_enabled', 'notifications.telegram_sent_at', 'servers.notify_enabled', 'servers.api_port'];

const item = (key: string, level: Level, info?: string): HealthItem => ({ key, level, info });
const msgOf = (e: unknown): string => (e instanceof Error ? e.message : '');

@Injectable()
export class HealthService {
  constructor(
    private readonly db: DataSource,
    private readonly config: ConfigService,
    private readonly checker: CheckerService,
    private readonly crypto: CryptoService,
  ) {}

  async general(): Promise<HealthItem[]> {
    const out: HealthItem[] = [];
    let tables: string[];
    try {
      await this.db.query('SELECT 1');
      const rows: Array<{ t: string }> = await this.db.query(
        `SELECT table_name AS t FROM information_schema.tables WHERE table_schema = 'public'`,
      );
      tables = rows.map((r) => r.t);
    } catch {
      return [item('database', 'fail')];
    }
    out.push(item('database', 'ok'));

    const missing = TABLES.filter((t) => !tables.includes(t));
    out.push(missing.length > 0 ? item('tables', 'fail', missing.join(', ')) : item('tables', 'ok'));

    const cols: Array<{ c: string }> = await this.db.query(
      `SELECT table_name || '.' || column_name AS c FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = ANY($1)`,
      [['devices', 'notifications', 'servers']],
    );
    const have = new Set(cols.map((x) => x.c));
    const missingCols = COLUMNS.filter((c) => !have.has(c));
    out.push(missingCols.length > 0 ? item('columns', 'fail', missingCols.join(', ')) : item('columns', 'ok'));

    out.push(this.config.get<string>('TELEGRAM_BOT_TOKEN')?.trim() ? item('tgToken', 'ok') : item('tgToken', 'warn'));
    if (tables.includes('telegram_settings')) {
      const t: Array<{ chat_id: string | null }> = await this.db.query(`SELECT chat_id FROM telegram_settings WHERE id = 1`);
      out.push(t[0]?.chat_id ? item('tgLinked', 'ok') : item('tgLinked', 'warn'));
    }
    out.push(this.config.get<string>('FRONTEND_ORIGIN')?.trim() ? item('origin', 'ok') : item('origin', 'warn'));
    out.push(this.config.get<string>('MONITOR_AUTO') === 'false' ? item('monitor', 'warn') : item('monitor', 'ok'));

    if (tables.includes('servers') && tables.includes('server_write_credentials')) {
      const s: Array<{ total: string; with_ip: string; with_write: string; verified: string }> = await this.db.query(
        `SELECT count(*) AS total, count(*) FILTER (WHERE s.ip_address IS NOT NULL) AS with_ip,
                count(w.server_id) AS with_write, count(w.verified_at) AS verified
         FROM servers s LEFT JOIN server_write_credentials w ON w.server_id = s.id
         WHERE s.deleted_at IS NULL`,
      );
      const r = s[0];
      const info = `${r.total}|${r.with_ip}|${r.with_write}|${r.verified}`;
      out.push(item('servers', Number(r.total) === 0 || Number(r.verified) === 0 ? 'warn' : 'ok', info));
    }
    if (tables.includes('card_packages')) {
      const p: Array<{ n: string }> = await this.db.query(`SELECT count(*) AS n FROM card_packages WHERE deleted_at IS NULL`);
      out.push(Number(p[0].n) === 0 ? item('packages', 'warn') : item('packages', 'ok', p[0].n));
    }
    return out;
  }

  // Tests one router step by step and stops at the first step that cannot continue.
  async server(id: string): Promise<HealthItem[]> {
    const rows: Array<{
      ip: string | null;
      api_port: number | null;
      username: string | null;
      password_enc: string | null;
    }> = await this.db.query(
      `SELECT host(s.ip_address) AS ip, s.api_port, w.username, w.password_enc
       FROM servers s LEFT JOIN server_write_credentials w ON w.server_id = s.id
       WHERE s.id = $1 AND s.deleted_at IS NULL`,
      [id],
    );
    const r = rows[0];
    if (!r) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Server not found.' });

    const out: HealthItem[] = [];
    if (!r.ip) return [item('s_ip', 'fail')];
    out.push(item('s_ip', 'ok', r.ip));
    if (!r.username || !r.password_enc) return [...out, item('s_write', 'fail')];
    out.push(item('s_write', 'ok'));

    let password: string;
    try {
      password = this.crypto.decrypt(r.password_enc);
    } catch {
      return [...out, item('s_decrypt', 'fail')];
    }

    const port = r.api_port ?? 8728;
    const tcp = await this.checker.run({ ip: r.ip, method: 'tcp', port, protocol: 'http' });
    out.push(item('s_api_port', tcp.ok ? 'ok' : 'fail', String(port)));
    if (!tcp.ok) return out;

    const conn = new RouterOSAPI({ host: r.ip, user: r.username, password, port, timeout: 10 });
    try {
      await conn.connect();
      out.push(item('s_login', 'ok'));
    } catch (e) {
      conn.close().catch(() => undefined);
      const auth = /cannot log in|invalid user|bad user|wrong password/i.test(msgOf(e));
      return [...out, item('s_login', 'fail', auth ? 'auth' : 'unreachable')];
    }

    try {
      try {
        const hs: unknown[] = await conn.write('/ip/hotspot/print');
        out.push(item('s_hotspot', hs.length > 0 ? 'ok' : 'warn', String(hs.length)));
      } catch {
        out.push(item('s_hotspot', 'warn', '0'));
      }
      try {
        const find = async (): Promise<Array<Record<string, string>>> =>
          conn.write('/ip/hotspot/user/profile/print', ['?name=wt-healthcheck']);
        if (!(await find())[0]) await conn.write('/ip/hotspot/user/profile/add', ['=name=wt-healthcheck']);
        const again = await find();
        if (again[0]) await conn.write('/ip/hotspot/user/profile/remove', [`=.id=${again[0]['.id']}`]);
        out.push(item('s_writeperm', 'ok'));
      } catch (e) {
        out.push(item('s_writeperm', 'fail', /not enough permissions/i.test(msgOf(e)) ? 'perm' : 'error'));
      }
    } finally {
      conn.close().catch(() => undefined);
    }

    const ftpPort = await this.checker.run({ ip: r.ip, method: 'tcp', port: 21, protocol: 'http' });
    out.push(item('s_ftp_port', ftpPort.ok ? 'ok' : 'fail'));
    if (ftpPort.ok) {
      const ftp = new FtpClient(10_000);
      try {
        await ftp.access({ host: r.ip, user: r.username, password, secure: false });
        out.push(item('s_ftp_login', 'ok'));
      } catch {
        out.push(item('s_ftp_login', 'fail'));
      } finally {
        ftp.close();
      }
    }

    const last: Array<{ last_status: string | null; last_error: string | null }> = await this.db
      .query(`SELECT last_status, last_error FROM server_backup_settings WHERE server_id = $1`, [id])
      .catch(() => []);
    if (last[0]?.last_status === 'failed') out.push(item('s_backup_last', 'warn', last[0].last_error ?? ''));
    return out;
  }
}