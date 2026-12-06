import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { createHash, randomBytes } from 'crypto';

const API = 'https://api.telegram.org';
const TICK_MS = 5000;
const FRESH_MS = 60 * 60 * 1000;
const LINK_MINUTES = 10;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const HELP =
  'الأوامر المتاحة:\n/status ملخص الأجهزة والسيرفرات\n/offline الأجهزة المقطوعة\n/find كلمة  بحث عن جهاز بالاسم أو الـ IP';

interface Reply<T> {
  ok: boolean;
  result?: T;
  code?: number;
  network?: boolean;
}

interface Update {
  update_id: number;
  message?: {
    text?: string;
    chat: { id: number; type: string; first_name?: string; username?: string };
  };
}

interface Settings {
  chat_id: string | null;
  chat_name: string | null;
  enabled: boolean;
  link_hash: string | null;
  link_expires_at: string | null;
  last_update_id: string;
  last_error: string | null;
}

export interface TelegramStatus {
  configured: boolean;
  botUsername: string | null;
  linked: boolean;
  chatName: string | null;
  enabled: boolean;
  lastError: string | null;
}

const sha = (s: string): string => createHash('sha256').update(s).digest('hex');

// Plain text only (no parse_mode), so a device name can never be read as markup.
function format(kind: string, title: string): string {
  switch (kind) {
    case 'device_offline':
      return `🔴 الجهاز انقطع\n${title}`;
    case 'device_online':
      return `🟢 الجهاز رجع الاتصال\n${title}`;
    case 'server_offline':
      return `🔴 السيرفر انقطع\n${title}`;
    case 'server_online':
      return `🟢 السيرفر رجع الاتصال\n${title}`;
    case 'backup_failed':
      return `⚠️ فشل النسخ الاحتياطي لسيرفر\n${title}`;
    case 'dish_renewal':
      return `📅 تجديد طبق قريب\n${title}`;
    case 'support_message':
      return `💬 رسالة دعم فني\n${title}`;
    default:
      return title;
  }
}

const dot = (status: string | null): string => (status === 'online' ? '🟢' : status === 'offline' ? '🔴' : '⚪');

@Injectable()
export class TelegramService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(TelegramService.name);
  private timer: ReturnType<typeof setInterval> | null = null;
  private busy = false;
  private botUsername: string | null = null;

  constructor(
    private readonly db: DataSource,
    private readonly config: ConfigService,
  ) {}

  onModuleInit(): void {
    if (!this.token()) {
      this.log.warn('TELEGRAM_BOT_TOKEN is not set. Telegram is disabled.');
      return;
    }
    void this.call('setMyCommands', {
      commands: [
        { command: 'status', description: 'ملخص الأجهزة والسيرفرات' },
        { command: 'offline', description: 'الأجهزة المقطوعة' },
        { command: 'find', description: 'بحث عن جهاز بالاسم أو الـ IP' },
      ],
    });
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.timer.unref();
    this.log.log('Telegram worker started.');
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private token(): string | undefined {
    const t = this.config.get<string>('TELEGRAM_BOT_TOKEN');
    return t && t.trim() ? t.trim() : undefined;
  }

  // The token is only ever used inside the request URL and is never logged.
  private async call<T>(method: string, body: unknown): Promise<Reply<T>> {
    const token = this.token();
    if (!token) return { ok: false, code: 0 };
    try {
      const res = await fetch(`${API}/bot${token}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15_000),
      });
      const json = (await res.json()) as { ok: boolean; result?: T; error_code?: number };
      return json.ok ? { ok: true, result: json.result } : { ok: false, code: json.error_code ?? res.status };
    } catch {
      return { ok: false, network: true };
    }
  }

  private async settings(): Promise<Settings> {
    const rows: Settings[] = await this.db.query(`SELECT * FROM telegram_settings WHERE id = 1`);
    return rows[0];
  }

  private async username(): Promise<string | null> {
    if (this.botUsername) return this.botUsername;
    const r = await this.call<{ username?: string }>('getMe', {});
    this.botUsername = r.result?.username ?? null;
    return this.botUsername;
  }

  async status(): Promise<TelegramStatus> {
    const s = await this.settings();
    const configured = !!this.token();
    return {
      configured,
      botUsername: configured ? await this.username() : null,
      linked: s.chat_id !== null,
      chatName: s.chat_name,
      enabled: s.enabled,
      lastError: s.last_error,
    };
  }

  async createLinkCode(): Promise<{ code: string; botUsername: string | null; minutes: number }> {
    const code = Array.from(randomBytes(8), (b) => ALPHABET[b % ALPHABET.length]).join('');
    await this.db.query(
      `UPDATE telegram_settings SET link_hash = $1, link_expires_at = now() + make_interval(mins => $2), updated_at = now()
       WHERE id = 1`,
      [sha(code), LINK_MINUTES],
    );
    return { code, botUsername: await this.username(), minutes: LINK_MINUTES };
  }

  async setEnabled(enabled: boolean): Promise<void> {
    await this.db.query(`UPDATE telegram_settings SET enabled = $1, last_error = NULL, updated_at = now() WHERE id = 1`, [enabled]);
  }

  async unlink(): Promise<void> {
    await this.db.query(
      `UPDATE telegram_settings SET chat_id = NULL, chat_name = NULL, link_hash = NULL, link_expires_at = NULL,
              last_error = NULL, updated_at = now() WHERE id = 1`,
    );
  }

  // Used by the test button and by other parts of the system.
  async sendText(text: string): Promise<boolean> {
    const s = await this.settings();
    if (!this.token() || s.chat_id === null) return false;
    const r = await this.call('sendMessage', { chat_id: Number(s.chat_id), text: text.slice(0, 3900) });
    return r.ok;
  }

  async sendDocument(filename: string, data: Buffer, caption: string): Promise<boolean> {
    const token = this.token();
    const s = await this.settings();
    if (!token || s.chat_id === null) return false;
    try {
      const form = new FormData();
      form.append('chat_id', String(s.chat_id));
      form.append('caption', caption.slice(0, 1000));
      form.append('document', new Blob([new Uint8Array(data)]), filename);
      const res = await fetch(`${API}/bot${token}/sendDocument`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(120_000),
      });
      const json = (await res.json()) as { ok: boolean };
      return json.ok;
    } catch {
      return false;
    }
  }

  private async tick(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await this.readUpdates();
      await this.sendPending();
    } catch (e) {
      this.log.error(`Telegram cycle failed: ${e instanceof Error ? e.message : 'unknown error'}`);
    } finally {
      this.busy = false;
    }
  }

  // A "/start CODE" message with a valid, unexpired code binds a chat. After that, only the
  // linked chat can run the commands; messages from any other chat are ignored.
  private async readUpdates(): Promise<void> {
    const s = await this.settings();
    const r = await this.call<Update[]>('getUpdates', {
      offset: Number(s.last_update_id) + 1,
      timeout: 0,
      allowed_updates: ['message'],
    });
    if (!r.ok || !r.result || r.result.length === 0) return;

    let last = Number(s.last_update_id);
    for (const u of r.result) {
      last = Math.max(last, u.update_id);
      const m = u.message;
      if (!m?.text || m.chat.type !== 'private') continue;

      const fresh = await this.settings();
      const match = /^\/start(?:@\w+)?\s+([A-Za-z0-9]{8})$/.exec(m.text.trim());
      if (match) {
        const valid =
          fresh.link_hash !== null &&
          fresh.link_expires_at !== null &&
          new Date(fresh.link_expires_at) > new Date() &&
          fresh.link_hash === sha(match[1].toUpperCase());
        if (!valid) continue;

        const name = [m.chat.first_name, m.chat.username ? `@${m.chat.username}` : null].filter(Boolean).join(' ').slice(0, 120);
        await this.db.query(
          `UPDATE telegram_settings SET chat_id = $1, chat_name = $2, enabled = true, link_hash = NULL,
                  link_expires_at = NULL, last_error = NULL, updated_at = now() WHERE id = 1`,
          [m.chat.id, name || null],
        );
        await this.call('sendMessage', {
          chat_id: m.chat.id,
          text: `✅ تم ربط WANTIK بنجاح. من الآن هتوصلك الإشعارات هنا.\n\n${HELP}`,
        });
        continue;
      }

      if (fresh.chat_id !== null && String(m.chat.id) === String(fresh.chat_id)) {
        await this.command(m.text, m.chat.id);
      }
    }
    await this.db.query(`UPDATE telegram_settings SET last_update_id = $1 WHERE id = 1`, [last]);
  }

  private async command(text: string, chatId: number): Promise<void> {
    const [raw, ...rest] = text.trim().split(/\s+/);
    const cmd = raw.toLowerCase().replace(/@\w+$/, '');
    const arg = rest.join(' ').trim();
    let reply = HELP;

    try {
      if (cmd === '/status') {
        const d: Array<{ online: string; offline: string; unchecked: string }> = await this.db.query(
          `SELECT count(*) FILTER (WHERE st.status = 'online') AS online,
                  count(*) FILTER (WHERE st.status = 'offline') AS offline,
                  count(*) FILTER (WHERE st.status IS NULL AND NOT d.is_draft) AS unchecked
           FROM devices d LEFT JOIN device_status st ON st.device_id = d.id WHERE d.deleted_at IS NULL`,
        );
        const sv: Array<{ online: string; total: string }> = await this.db.query(
          `SELECT count(*) FILTER (WHERE st.status = 'online') AS online, count(*) AS total
           FROM servers s LEFT JOIN server_status st ON st.server_id = s.id WHERE s.deleted_at IS NULL`,
        );
        reply =
          `📊 الأجهزة\n🟢 متصل: ${d[0].online}\n🔴 مقطوع: ${d[0].offline}\n⚪ لم يُفحص: ${d[0].unchecked}\n\n` +
          `🖥 السيرفرات المتصلة: ${sv[0].online} من ${sv[0].total}`;
      } else if (cmd === '/offline') {
        const rows: Array<{ name: string; ip: string | null; area: string; total: string }> = await this.db.query(
          `SELECT d.name, host(d.ip_address) AS ip, a.name AS area, count(*) OVER() AS total
           FROM devices d JOIN areas a ON a.id = d.area_id JOIN device_status st ON st.device_id = d.id
           WHERE d.deleted_at IS NULL AND st.status = 'offline'
           ORDER BY lower(d.name) LIMIT 25`,
        );
        reply =
          rows.length === 0
            ? '🟢 كل الأجهزة المفحوصة متصلة.'
            : `🔴 الأجهزة المقطوعة (${rows[0].total}):\n` + rows.map((r) => `• ${r.name} — ${r.ip ?? '—'} — ${r.area}`).join('\n');
      } else if (cmd === '/find') {
        if (!arg) {
          reply = 'اكتب كلمة البحث بعد الأمر، مثال:\n/find برج';
        } else {
          const pattern = `%${arg.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
          const rows: Array<{ name: string; ip: string | null; area: string; status: string | null }> = await this.db.query(
            `SELECT d.name, host(d.ip_address) AS ip, a.name AS area, st.status
             FROM devices d JOIN areas a ON a.id = d.area_id LEFT JOIN device_status st ON st.device_id = d.id
             WHERE d.deleted_at IS NULL AND (d.name ILIKE $1 OR host(d.ip_address) ILIKE $1)
             ORDER BY lower(d.name) LIMIT 10`,
            [pattern],
          );
          reply =
            rows.length === 0
              ? 'لا توجد أجهزة تطابق البحث.'
              : rows.map((r) => `${dot(r.status)} ${r.name} — ${r.ip ?? '—'} — ${r.area}`).join('\n');
        }
      }
    } catch {
      reply = 'حصل خطأ أثناء تنفيذ الأمر. حاول مرة أخرى.';
    }
    await this.call('sendMessage', { chat_id: chatId, text: reply.slice(0, 3900) });
  }

  private async sendPending(): Promise<void> {
    const s = await this.settings();
    if (s.chat_id === null || !s.enabled) return;

    const rows: Array<{ id: string; kind: string; title: string; created_at: string }> = await this.db.query(
      `SELECT id, kind, title, created_at FROM notifications WHERE telegram_sent_at IS NULL ORDER BY id LIMIT 10`,
    );
    for (const n of rows) {
      const old = Date.now() - new Date(n.created_at).getTime() > FRESH_MS;
      if (!old) {
        const r = await this.call('sendMessage', { chat_id: Number(s.chat_id), text: format(n.kind, n.title) });
        if (r.network) return;
        if (!r.ok) {
          const blocked = r.code === 403 || r.code === 400;
          await this.db.query(
            `UPDATE telegram_settings SET last_error = $1, enabled = enabled AND NOT $2::boolean, updated_at = now() WHERE id = 1`,
            [`Telegram error ${r.code ?? 'unknown'}`, blocked],
          );
          return;
        }
      }
      await this.db.query(`UPDATE notifications SET telegram_sent_at = now() WHERE id = $1`, [n.id]);
    }
  }
}