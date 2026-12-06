import { Injectable } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';

export interface NotificationItem {
  id: number;
  kind: string;
  severity: string;
  title: string;
  body: string | null;
  refType: string | null;
  refId: string | null;
  createdAt: string;
  read: boolean;
}

export interface NotificationsPage {
  items: NotificationItem[];
  total: number;
  page: number;
  pageSize: number;
}

interface Row {
  id: string;
  kind: string;
  severity: string;
  title: string;
  body: string | null;
  ref_type: string | null;
  ref_id: string | null;
  created_at: string;
  read_at: string | null;
  total: string;
}

const SIX_HOURS = 6 * 60 * 60 * 1000;

@Injectable()
export class NotificationsService implements OnModuleInit, OnModuleDestroy {
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly db: DataSource) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      this.db
        .query(`DELETE FROM notifications WHERE created_at < now() - interval '90 days'`)
        .catch(() => undefined);
    }, SIX_HOURS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async list(page: number, pageSize: number, unreadOnly: boolean): Promise<NotificationsPage> {
    const rows: Row[] = await this.db.query(
      `SELECT id, kind, severity, title, body, ref_type, ref_id, created_at, read_at, count(*) OVER() AS total
       FROM notifications
       WHERE (NOT $1::boolean OR read_at IS NULL)
       ORDER BY id DESC
       LIMIT $2 OFFSET $3`,
      [unreadOnly, pageSize, (page - 1) * pageSize],
    );
    return {
      items: rows.map((r) => ({
        id: Number(r.id),
        kind: r.kind,
        severity: r.severity,
        title: r.title,
        body: r.body,
        refType: r.ref_type,
        refId: r.ref_id,
        createdAt: r.created_at,
        read: r.read_at !== null,
      })),
      total: rows.length > 0 ? Number(rows[0].total) : 0,
      page,
      pageSize,
    };
  }

  async unread(): Promise<{ unread: number }> {
    const r: Array<{ n: string }> = await this.db.query(
      `SELECT count(*) AS n FROM notifications WHERE read_at IS NULL`,
    );
    return { unread: Number(r[0].n) };
  }

  async markRead(ids?: number[]): Promise<{ updated: number }> {
    const rows: Array<{ id: string }> = await this.db.query(
      `UPDATE notifications SET read_at = now()
       WHERE read_at IS NULL AND ($1::bigint[] IS NULL OR id = ANY($1::bigint[]))
       RETURNING id`,
      [ids && ids.length > 0 ? ids : null],
    );
    return { updated: rows.length };
  }
}