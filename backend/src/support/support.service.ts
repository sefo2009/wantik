import {
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  UnprocessableEntityException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { SessionUser } from '../auth/auth.service';
import type { SendDto } from './dto/support.dto';

export type Side = 'admin' | 'area';
export type Kind = 'image' | 'audio';

export const IMAGE_MAX = 5 * 1024 * 1024;
export const AUDIO_MAX = 3 * 1024 * 1024;

export interface ChatMessage {
  id: number;
  from: Side;
  text: string | null;
  at: string;
  attachment: { id: string; kind: Kind; durationMs: number | null } | null;
}

export interface ChatPage {
  items: ChatMessage[];
  peerReadId: number;
}

export interface ThreadItem {
  areaId: string;
  name: string;
  isActive: boolean;
  unread: number;
  lastAt: string | null;
  lastFrom: Side | null;
  lastText: string | null;
  lastKind: Kind | null;
}

interface MsgRow {
  id: string;
  sender_role: Side;
  body: string | null;
  created_at: string;
  attachment_id: string | null;
  kind: Kind | null;
  duration_ms: number | null;
}

interface ThreadRow {
  area_id: string;
  name: string;
  is_active: boolean;
  last_at: string | null;
  last_from: Side | null;
  last_text: string | null;
  last_kind: Kind | null;
  unread: string;
}

const MSG = `
  SELECT m.id, m.sender_role, m.body, m.created_at, m.attachment_id, a.kind, a.duration_ms
  FROM support_messages m
  LEFT JOIN support_attachments a ON a.id = m.attachment_id`;

const toMsg = (r: MsgRow): ChatMessage => ({
  id: Number(r.id),
  from: r.sender_role,
  text: r.body,
  at: r.created_at,
  attachment: r.attachment_id && r.kind ? { id: r.attachment_id, kind: r.kind, durationMs: r.duration_ms } : null,
});

const notFound = () => new NotFoundException({ code: 'NOT_FOUND', message: 'Conversation not found.' });
const invalid = (code: string, message: string) => new UnprocessableEntityException({ code, message });

// The type comes from the file's real first bytes, never from the name or the header the browser sent.
function sniff(b: Buffer): { kind: Kind; mime: string } | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { kind: 'image', mime: 'image/jpeg' };
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { kind: 'image', mime: 'image/png' };
  }
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    return { kind: 'image', mime: 'image/webp' };
  }
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { kind: 'audio', mime: 'audio/webm' };
  if (b.toString('ascii', 0, 4) === 'OggS') return { kind: 'audio', mime: 'audio/ogg' };
  if (b.toString('ascii', 4, 8) === 'ftyp') return { kind: 'audio', mime: 'audio/mp4' };
  return null;
}

@Injectable()
export class SupportService {
  constructor(private readonly db: DataSource) {}

  // Admin can open any area. A technician can only open the area of their own account.
  async access(user: SessionUser, areaId: string): Promise<Side> {
    if (user.role === 'admin') {
      const r = await this.db.query(`SELECT 1 FROM areas WHERE id = $1 AND deleted_at IS NULL`, [areaId]);
      if (r.length > 0) return 'admin';
    } else if (user.role === 'technician' && user.areaId === areaId) {
      return 'area';
    }
    throw notFound();
  }

  async threads(): Promise<ThreadItem[]> {
    const rows: ThreadRow[] = await this.db.query(
      `SELECT a.id AS area_id, a.name, a.is_active,
              lm.created_at AS last_at, lm.sender_role AS last_from, lm.body AS last_text, lat.kind AS last_kind,
              (SELECT count(*) FROM support_messages m
                WHERE m.area_id = a.id AND m.sender_role = 'area'
                  AND m.id > COALESCE(r.last_read_id, 0)) AS unread
       FROM areas a
       LEFT JOIN LATERAL (
         SELECT m.created_at, m.sender_role, m.body, m.attachment_id
         FROM support_messages m WHERE m.area_id = a.id ORDER BY m.id DESC LIMIT 1
       ) lm ON true
       LEFT JOIN support_attachments lat ON lat.id = lm.attachment_id
       LEFT JOIN support_reads r ON r.area_id = a.id AND r.side = 'admin'
       WHERE a.deleted_at IS NULL
       ORDER BY lm.created_at DESC NULLS LAST, lower(a.name)`,
    );
    return rows.map((r) => ({
      areaId: r.area_id,
      name: r.name,
      isActive: r.is_active,
      unread: Number(r.unread),
      lastAt: r.last_at,
      lastFrom: r.last_from,
      lastText: r.last_text,
      lastKind: r.last_kind,
    }));
  }

  async unread(user: SessionUser): Promise<{ unread: number }> {
    if (user.role === 'admin') {
      const r: Array<{ n: string }> = await this.db.query(
        `SELECT count(*) AS n FROM support_messages m
         JOIN areas a ON a.id = m.area_id AND a.deleted_at IS NULL
         LEFT JOIN support_reads r ON r.area_id = m.area_id AND r.side = 'admin'
         WHERE m.sender_role = 'area' AND m.id > COALESCE(r.last_read_id, 0)`,
      );
      return { unread: Number(r[0].n) };
    }
    if (user.role === 'technician' && user.areaId) {
      const r: Array<{ n: string }> = await this.db.query(
        `SELECT count(*) AS n FROM support_messages m
         LEFT JOIN support_reads r ON r.area_id = m.area_id AND r.side = 'area'
         WHERE m.area_id = $1 AND m.sender_role = 'admin' AND m.id > COALESCE(r.last_read_id, 0)`,
        [user.areaId],
      );
      return { unread: Number(r[0].n) };
    }
    return { unread: 0 };
  }

  async messages(user: SessionUser, areaId: string, after?: number): Promise<ChatPage> {
    const side = await this.access(user, areaId);
    const peer: Side = side === 'admin' ? 'area' : 'admin';
    const rows: MsgRow[] =
      after !== undefined
        ? await this.db.query(`${MSG} WHERE m.area_id = $1 AND m.id > $2 ORDER BY m.id ASC LIMIT 100`, [areaId, after])
        : (await this.db.query(`${MSG} WHERE m.area_id = $1 ORDER BY m.id DESC LIMIT 50`, [areaId])).reverse();
    const read: Array<{ last_read_id: string }> = await this.db.query(
      `SELECT last_read_id FROM support_reads WHERE area_id = $1 AND side = $2`,
      [areaId, peer],
    );
    return { items: rows.map(toMsg), peerReadId: Number(read[0]?.last_read_id ?? 0) };
  }

  async send(user: SessionUser, areaId: string, dto: SendDto): Promise<ChatMessage> {
    const side = await this.access(user, areaId);
    const text = dto.text?.trim() || null;
    if (!text && !dto.attachmentId) throw invalid('EMPTY', 'Write a message or attach a file.');

    if (dto.attachmentId) {
      const ok = await this.db.query(
        `SELECT 1 FROM support_attachments a
         WHERE a.id = $1 AND a.area_id = $2
           AND NOT EXISTS (SELECT 1 FROM support_messages m WHERE m.attachment_id = a.id)`,
        [dto.attachmentId, areaId],
      );
      if (ok.length === 0) throw invalid('ATTACHMENT_INVALID', 'The attachment is not valid.');
    }

    const rows: Array<{ id: string }> = await this.db.query(
      `INSERT INTO support_messages (area_id, sender_role, sender_id, body, attachment_id)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [areaId, side, user.id, text, dto.attachmentId ?? null],
    );
    const id = Number(rows[0].id);
        if (side === 'area') {
      const a: Array<{ name: string }> = await this.db.query(`SELECT name FROM areas WHERE id = $1`, [areaId]);
      const snippet = text ?? '📎';
      // Already marked as read: the bell counts support messages itself, this row only feeds Telegram.
      await this.db.query(
        `INSERT INTO notifications (kind, severity, title, ref_type, ref_id, read_at)
         VALUES ('support_message', 'info', $1, 'area', $2, now())`,
        [`${a[0]?.name ?? ''}: ${snippet}`.slice(0, 190), areaId],
      );
    }
    await this.markRead(user, areaId);
    const page = await this.messages(user, areaId, id - 1);
    return page.items[0];
  }

  async saveAttachment(
    user: SessionUser,
    areaId: string,
    body: Buffer,
    durationMs: number | null,
  ): Promise<{ id: string; kind: Kind }> {
    const t = sniff(body);
    if (!t) throw new UnsupportedMediaTypeException({ code: 'BAD_FILE', message: 'Unsupported file.' });
    if (body.length > (t.kind === 'image' ? IMAGE_MAX : AUDIO_MAX)) {
      throw new PayloadTooLargeException({ code: 'TOO_LARGE', message: 'File is too large.' });
    }
    const rows: Array<{ id: string }> = await this.db.query(
      `INSERT INTO support_attachments (area_id, kind, mime, size_bytes, duration_ms, data, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [areaId, t.kind, t.mime, body.length, t.kind === 'audio' ? durationMs : null, body, user.id],
    );
    return { id: rows[0].id, kind: t.kind };
  }

  async attachment(user: SessionUser, id: string): Promise<{ mime: string; data: Buffer }> {
    const rows: Array<{ area_id: string; mime: string; data: Buffer }> = await this.db.query(
      `SELECT area_id, mime, data FROM support_attachments WHERE id = $1`,
      [id],
    );
    if (!rows[0]) throw notFound();
    await this.access(user, rows[0].area_id);
    return { mime: rows[0].mime, data: rows[0].data };
  }

  async markRead(user: SessionUser, areaId: string): Promise<{ ok: true }> {
    const side = await this.access(user, areaId);
    await this.db.query(
      `INSERT INTO support_reads (area_id, side, last_read_id)
       SELECT $1::uuid, $2::text, COALESCE(max(id), 0) FROM support_messages WHERE area_id = $1::uuid
       ON CONFLICT (area_id, side) DO UPDATE
       SET last_read_id = GREATEST(support_reads.last_read_id, EXCLUDED.last_read_id)`,
      [areaId, side],
    );
    return { ok: true };
  }
}