import {
  BadGatewayException,
  ConflictException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client as FtpClient } from 'basic-ftp';
import { RouterOSAPI } from 'node-routeros';
import { Writable } from 'stream';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { routerError } from '../cards/hotspot.service';
import { CryptoService } from '../crypto/crypto.service';
import { TelegramService } from '../telegram/telegram.service';

const TICK_MS = 60_000;
const KEEP = 30;
const MAX_BYTES = 30 * 1024 * 1024;
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

interface Creds {
  name: string;
  host: string;
  port: number;
  user: string;
  password: string;
}

export interface BackupServer {
  id: string;
  name: string;
  ipAddress: string | null;
  ready: boolean;
  enabled: boolean;
  intervalHours: number;
  lastRunAt: string | null;
  lastStatus: string | null;
  lastError: string | null;
  backupCount: number;
  lastBackupAt: string | null;
}

export interface BackupItem {
  id: string;
  serverId: string;
  serverName: string;
  filename: string;
  sizeBytes: number;
  source: string;
  sentTelegram: boolean;
  createdAt: string;
}

const notFound = () => new NotFoundException({ code: 'NOT_FOUND', message: 'Not found.' });
const invalid = (code: string, message: string) => new UnprocessableEntityException({ code, message });
const codeOf = (e: unknown): string =>
  e instanceof HttpException ? ((e.getResponse() as { code?: string }).code ?? 'ERROR') : 'ERROR';

@Injectable()
export class BackupsService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(BackupsService.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private busy = false;
  private readonly running = new Set<string>();

  constructor(
    private readonly db: DataSource,
    private readonly audit: AuditService,
    private readonly crypto: CryptoService,
    private readonly telegram: TelegramService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit(): void {
    if (this.config.get<string>('MONITOR_AUTO') === 'false') return;
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const due: Array<{ id: string }> = await this.db.query(
        `SELECT s.id
         FROM servers s
         JOIN server_backup_settings b ON b.server_id = s.id AND b.enabled
         JOIN server_write_credentials w ON w.server_id = s.id
         WHERE s.deleted_at IS NULL AND s.ip_address IS NOT NULL
           AND (b.last_run_at IS NULL OR b.last_run_at < now() - make_interval(hours => b.interval_hours))
         LIMIT 2`,
      );
      for (const d of due) {
        try {
          await this.run(d.id, 'auto', null, null);
        } catch {
          /* run() already recorded the failure and raised the alert */
        }
      }
    } catch (e) {
      this.log.error(`Backup cycle failed: ${e instanceof Error ? e.message : 'unknown error'}`);
    } finally {
      this.busy = false;
    }
  }

  private async creds(serverId: string): Promise<Creds> {
    const rows: Array<{
      name: string;
      ip: string | null;
      api_port: number | null;
      username: string | null;
      password_enc: string | null;
    }> = await this.db.query(
      `SELECT s.name, host(s.ip_address) AS ip, s.api_port, w.username, w.password_enc
       FROM servers s
       LEFT JOIN server_write_credentials w ON w.server_id = s.id
       WHERE s.id = $1 AND s.deleted_at IS NULL`,
      [serverId],
    );
    const r = rows[0];
    if (!r) throw notFound();
    if (!r.ip) throw invalid('SERVER_IP_MISSING', 'Set the router IP address first.');
    if (!r.username || !r.password_enc) throw invalid('WRITE_NOT_READY', 'Activate card control first.');
    return { name: r.name, host: r.ip, port: r.api_port ?? 8728, user: r.username, password: this.crypto.decrypt(r.password_enc) };
  }

  private async fetchFile(c: Creds, remote: string): Promise<Buffer> {
    const client = new FtpClient(20_000);
    const chunks: Buffer[] = [];
    let size = 0;
    const sink = new Writable({
      write(chunk: Buffer, _enc, cb) {
        size += chunk.length;
        if (size > MAX_BYTES) return cb(new Error('file too large'));
        chunks.push(chunk);
        cb();
      },
    });
    try {
      await client.access({ host: c.host, user: c.user, password: c.password, secure: false });
      await client.downloadTo(sink, remote);
    } finally {
      client.close();
    }
    return Buffer.concat(chunks);
  }

  private async cleanup(conn: InstanceType<typeof RouterOSAPI>, file: string): Promise<void> {
    try {
      const f: Array<Record<string, string>> = await conn.write('/file/print', [`?name=${file}`]);
      if (f[0]) await conn.write('/file/remove', [`=.id=${f[0]['.id']}`]);
    } catch {
      /* the file simply stays on the router */
    } finally {
      conn.close().catch(() => undefined);
    }
  }

  // Creates the backup on the router, pulls it over FTP, then removes it from the router.
  private async download(c: Creds): Promise<Buffer> {
    const name = `wt${Date.now()}`;
    const remote = `${name}.backup`;
    const conn = new RouterOSAPI({ host: c.host, user: c.user, password: c.password, port: c.port, timeout: 20 });
    try {
      await conn.connect();
      await conn.write('/system/backup/save', [`=name=${name}`, '=dont-encrypt=yes']);
    } catch (e) {
      conn.close().catch(() => undefined);
      throw routerError(e);
    }
    await sleep(3000);
    let data: Buffer;
    try {
      data = await this.fetchFile(c, remote);
    } catch {
      await this.cleanup(conn, remote);
      throw new BadGatewayException({ code: 'BACKUP_FTP_FAILED', message: 'Could not download the file.' });
    }
    await this.cleanup(conn, remote);
    if (data.length < 200) throw new BadGatewayException({ code: 'BACKUP_FTP_FAILED', message: 'The file is empty.' });
    return data;
  }

  private async recordFailure(serverId: string, name: string, code: string, notify: boolean): Promise<void> {
    await this.db.query(
      `INSERT INTO server_backup_settings (server_id, last_run_at, last_status, last_error)
       VALUES ($1, now(), 'failed', $2)
       ON CONFLICT (server_id) DO UPDATE SET last_run_at = now(), last_status = 'failed', last_error = $2`,
      [serverId, code],
    );
    if (notify) {
      await this.db.query(
        `INSERT INTO notifications (kind, severity, title, ref_type, ref_id)
         VALUES ('backup_failed', 'warning', $1, 'server', $2)`,
        [name, serverId],
      );
    }
  }

  async run(serverId: string, source: 'auto' | 'manual', actorId: string | null, ip: string | null) {
    if (this.running.has(serverId)) throw new ConflictException({ code: 'BACKUP_BUSY', message: 'A backup is already running.' });
    this.running.add(serverId);
    let name = '';
    try {
      const c = await this.creds(serverId);
      name = c.name;
      const data = await this.download(c);

      const slug = c.name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'server';
      const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
      const filename = `wantik-${slug}-${stamp}.backup`;

      const rows: Array<{ id: string }> = await this.db.query(
        `INSERT INTO server_backups (server_id, filename, size_bytes, data, source, created_by)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [serverId, filename, data.length, data, source, actorId],
      );
      await this.db.query(
        `DELETE FROM server_backups WHERE server_id = $1
           AND id NOT IN (SELECT id FROM server_backups WHERE server_id = $1 ORDER BY created_at DESC LIMIT $2)`,
        [serverId, KEEP],
      );
      await this.db.query(
        `INSERT INTO server_backup_settings (server_id, last_run_at, last_status, last_error)
         VALUES ($1, now(), 'ok', NULL)
         ON CONFLICT (server_id) DO UPDATE SET last_run_at = now(), last_status = 'ok', last_error = NULL`,
        [serverId],
      );

      const sent = await this.telegram.sendDocument(
        filename,
        data,
        `💾 نسخة احتياطية\n${c.name}\n${new Date().toLocaleString('en-GB')}`,
      );
      if (sent) await this.db.query(`UPDATE server_backups SET sent_telegram = true WHERE id = $1`, [rows[0].id]);

      await this.audit.log(actorId, source === 'manual' ? 'server_backup_manual' : 'server_backup_auto', 'server', serverId, ip, {
        bytes: data.length,
      });
      return { id: rows[0].id, filename, sizeBytes: data.length, sentTelegram: sent };
    } catch (e) {
      await this.recordFailure(serverId, name, codeOf(e), source === 'auto' && name !== '').catch(() => undefined);
      throw e;
    } finally {
      this.running.delete(serverId);
    }
  }

  async servers(): Promise<BackupServer[]> {
    const rows: Array<{
      id: string;
      name: string;
      ip: string | null;
      ready: boolean;
      enabled: boolean;
      interval_hours: number;
      last_run_at: string | null;
      last_status: string | null;
      last_error: string | null;
      cnt: string;
      last_backup: string | null;
    }> = await this.db.query(
      `SELECT s.id, s.name, host(s.ip_address) AS ip, (w.server_id IS NOT NULL) AS ready,
              COALESCE(b.enabled, false) AS enabled, COALESCE(b.interval_hours, 24) AS interval_hours,
              b.last_run_at, b.last_status, b.last_error,
              (SELECT count(*) FROM server_backups k WHERE k.server_id = s.id) AS cnt,
              (SELECT max(created_at) FROM server_backups k WHERE k.server_id = s.id) AS last_backup
       FROM servers s
       LEFT JOIN server_write_credentials w ON w.server_id = s.id
       LEFT JOIN server_backup_settings b ON b.server_id = s.id
       WHERE s.deleted_at IS NULL
       ORDER BY lower(s.name)`,
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      ipAddress: r.ip,
      ready: r.ready,
      enabled: r.enabled,
      intervalHours: r.interval_hours,
      lastRunAt: r.last_run_at,
      lastStatus: r.last_status,
      lastError: r.last_error,
      backupCount: Number(r.cnt),
      lastBackupAt: r.last_backup,
    }));
  }

  async setSchedule(serverId: string, enabled: boolean, hours: number, actorId: string | null, ip: string | null) {
    const exists = await this.db.query(`SELECT 1 FROM servers WHERE id = $1 AND deleted_at IS NULL`, [serverId]);
    if (exists.length === 0) throw notFound();
    await this.db.query(
      `INSERT INTO server_backup_settings (server_id, enabled, interval_hours) VALUES ($1, $2, $3)
       ON CONFLICT (server_id) DO UPDATE SET enabled = EXCLUDED.enabled, interval_hours = EXCLUDED.interval_hours`,
      [serverId, enabled, hours],
    );
    await this.audit.log(actorId, 'server_backup_schedule', 'server', serverId, ip, { enabled, hours });
    return { ok: true as const };
  }

  async list(serverId: string | undefined, pageSize: number): Promise<BackupItem[]> {
    const rows: Array<{
      id: string;
      server_id: string;
      server_name: string;
      filename: string;
      size_bytes: number;
      source: string;
      sent_telegram: boolean;
      created_at: string;
    }> = await this.db.query(
      `SELECT k.id, k.server_id, s.name AS server_name, k.filename, k.size_bytes, k.source, k.sent_telegram, k.created_at
       FROM server_backups k
       JOIN servers s ON s.id = k.server_id
       WHERE ($1::uuid IS NULL OR k.server_id = $1::uuid)
       ORDER BY k.created_at DESC
       LIMIT $2`,
      [serverId ?? null, pageSize],
    );
    return rows.map((r) => ({
      id: r.id,
      serverId: r.server_id,
      serverName: r.server_name,
      filename: r.filename,
      sizeBytes: r.size_bytes,
      source: r.source,
      sentTelegram: r.sent_telegram,
      createdAt: r.created_at,
    }));
  }

  async file(id: string): Promise<{ filename: string; data: Buffer }> {
    const rows: Array<{ filename: string; data: Buffer }> = await this.db.query(
      `SELECT filename, data FROM server_backups WHERE id = $1`,
      [id],
    );
    if (!rows[0]) throw notFound();
    return rows[0];
  }

  async remove(id: string, actorId: string | null, ip: string | null): Promise<void> {
    const rows: Array<{ id: string }> = await this.db.query(`DELETE FROM server_backups WHERE id = $1 RETURNING id`, [id]);
    if (!rows[0]) throw notFound();
    await this.audit.log(actorId, 'server_backup_deleted', 'server', null, ip, { id });
  }
}