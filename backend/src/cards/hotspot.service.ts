import { BadGatewayException, Injectable } from '@nestjs/common';
import { RouterOSAPI } from 'node-routeros';

export interface ProfileSpec {
  name: string;
  rateLimit: string;
  sharedUsers: number;
  macCookie: boolean;
  macCookieDays: number | null;
}

type Row = Record<string, string>;

// Only the administrator reaches these endpoints, so the router's own sentence is returned
// as "detail". It helps to find the real cause. It never contains a password.
export function routerError(e: unknown): BadGatewayException {
  const msg = e instanceof Error ? e.message : '';
  const code = /cannot log in|invalid user|bad user|wrong password/i.test(msg)
    ? 'ROUTER_AUTH_FAILED'
    : /not enough permissions/i.test(msg)
      ? 'ROUTER_NO_PERMISSION'
      : /time(d)? ?out|ECONNREFUSED|EHOSTUNREACH|ENETUNREACH|ETIMEDOUT/i.test(msg)
        ? 'ROUTER_UNREACHABLE'
        : 'ROUTER_ERROR';
  const detail = msg.replace(/\s+/g, ' ').trim().slice(0, 160);
  return new BadGatewayException({ code, message: 'Router operation failed.', detail });
}

@Injectable()
export class HotspotService {
  async identity(host: string, port: number, user: string, password: string): Promise<string | null> {
    const conn = new RouterOSAPI({ host, user, password, port, timeout: 8 });
    try {
      await conn.connect();
      const rows: Row[] = await conn.write('/system/identity/print');
      return rows[0]?.name ?? null;
    } finally {
      conn.close().catch(() => undefined);
    }
  }

  // Creates the hotspot user profile, or updates it when it already exists.
  async ensureProfile(
    host: string,
    port: number,
    user: string,
    password: string,
    p: ProfileSpec,
  ): Promise<'created' | 'updated'> {
    const conn = new RouterOSAPI({ host, user, password, port, timeout: 8 });
    try {
      await conn.connect();
      const found: Row[] = await conn.write('/ip/hotspot/user/profile/print', [`?name=${p.name}`]);
      const common = [
        `=shared-users=${p.sharedUsers}`,
        `=add-mac-cookie=${p.macCookie ? 'yes' : 'no'}`,
        ...(p.macCookie && p.macCookieDays ? [`=mac-cookie-timeout=${p.macCookieDays}d`] : []),
      ];
      if (found[0]) {
        // On update an empty rate-limit clears the old limit.
        await conn.write('/ip/hotspot/user/profile/set', [`=.id=${found[0]['.id']}`, `=rate-limit=${p.rateLimit}`, ...common]);
        return 'updated';
      }
      await conn.write('/ip/hotspot/user/profile/add', [
        `=name=${p.name}`,
        ...(p.rateLimit ? [`=rate-limit=${p.rateLimit}`] : []),
        ...common,
      ]);
      return 'created';
    } finally {
      conn.close().catch(() => undefined);
    }
  }
}