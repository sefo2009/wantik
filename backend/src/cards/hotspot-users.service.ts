import { Injectable } from '@nestjs/common';
import { RouterOSAPI } from 'node-routeros';
import type { RouterCreds } from './card-servers.service';
import { routerError } from './hotspot.service';

export interface UserSpec {
  id: number;
  name: string;
  password: string | null;
  profile: string;
  comment: string;
  limitUptime: string | null;
  limitBytes: number | null;
}

export type UserRow = Record<string, string>;

const CHUNK = 50;

const open = (c: RouterCreds) =>
  new RouterOSAPI({ host: c.host, user: c.user, password: c.password, port: c.port, timeout: 15 });

@Injectable()
export class HotspotUsersService {
  // Adds the users one by one. "Already exists" counts as done, so a retry after a failure is safe.
  async addUsers(c: RouterCreds, specs: UserSpec[], onChunk: (ids: number[]) => Promise<void>): Promise<void> {
    const conn = open(c);
    let done: number[] = [];
    try {
      await conn.connect();
      for (const s of specs) {
        try {
          await conn.write('/ip/hotspot/user/add', [
            `=name=${s.name}`,
            ...(s.password ? [`=password=${s.password}`] : []),
            `=profile=${s.profile}`,
            `=comment=${s.comment}`,
            ...(s.limitUptime ? [`=limit-uptime=${s.limitUptime}`] : []),
            ...(s.limitBytes ? [`=limit-bytes-total=${s.limitBytes}`] : []),
          ]);
        } catch (e) {
          if (!/already have/i.test(e instanceof Error ? e.message : '')) throw e;
        }
        done.push(s.id);
        if (done.length >= CHUNK) {
          await onChunk(done);
          done = [];
        }
      }
      if (done.length > 0) await onChunk(done);
    } catch (e) {
      if (done.length > 0) await onChunk(done).catch(() => undefined);
      throw routerError(e);
    } finally {
      conn.close().catch(() => undefined);
    }
  }

  async readByComment(c: RouterCreds, comments: string[]): Promise<Record<string, UserRow[]>> {
    const conn = open(c);
    try {
      await conn.connect();
      const out: Record<string, UserRow[]> = {};
      for (const cm of comments) out[cm] = await conn.write('/ip/hotspot/user/print', [`?comment=${cm}`]);
      return out;
    } catch (e) {
      throw routerError(e);
    } finally {
      conn.close().catch(() => undefined);
    }
  }

  async removeByComment(c: RouterCreds, comment: string): Promise<number> {
    const conn = open(c);
    try {
      await conn.connect();
      const rows: UserRow[] = await conn.write('/ip/hotspot/user/print', [`?comment=${comment}`]);
      const ids = rows.map((r) => r['.id']).filter(Boolean);
      for (let i = 0; i < ids.length; i += 100) {
        await conn.write('/ip/hotspot/user/remove', [`=numbers=${ids.slice(i, i + 100).join(',')}`]);
      }
      return ids.length;
    } catch (e) {
      throw routerError(e);
    } finally {
      conn.close().catch(() => undefined);
    }
  }
}