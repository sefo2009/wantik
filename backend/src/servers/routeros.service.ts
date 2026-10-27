import { Injectable } from '@nestjs/common';
import { RouterOSAPI } from 'node-routeros';

export interface RouterProbe {
  identity: string | null;
  version: string | null;
  boardName: string | null;
  cpuLoad: number | null;
  uptime: string | null;
  hotspotActive: number | null;
}

export interface HotspotClient {
  user: string;
  address: string | null;
  mac: string | null;
  uptime: string | null;
  bytesIn: number;
  bytesOut: number;
  loginBy: string | null;
}

type Row = Record<string, string>;

const toNum = (v: string | undefined): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

@Injectable()
export class RouterosService {
  async probe(host: string, port: number, user: string, password: string): Promise<RouterProbe> {
    const conn = new RouterOSAPI({ host, user, password, port, timeout: 8 });
    try {
      await conn.connect();
      const identity: Row[] = await conn.write('/system/identity/print');
      const resource: Row[] = await conn.write('/system/resource/print');
      const r = resource[0] ?? {};

      let hotspotActive: number | null = null;
      try {
        const counted: Row[] = await conn.write('/ip/hotspot/active/print', ['=count-only=']);
        const n = Number(counted[0]?.ret);
        if (Number.isInteger(n)) {
          hotspotActive = n;
        } else {
          const all: Row[] = await conn.write('/ip/hotspot/active/print');
          hotspotActive = all.length;
        }
      } catch {
        hotspotActive = null;
      }

      const cpu = Number(r['cpu-load']);
      return {
        identity: identity[0]?.name ?? null,
        version: r.version ?? null,
        boardName: r['board-name'] ?? null,
        cpuLoad: Number.isFinite(cpu) ? cpu : null,
        uptime: r.uptime ?? null,
        hotspotActive,
      };
    } finally {
      conn.close().catch(() => undefined);
    }
  }

  // Read-only: lists the users currently logged in to the hotspot.
  async hotspotClients(host: string, port: number, user: string, password: string): Promise<HotspotClient[]> {
    const conn = new RouterOSAPI({ host, user, password, port, timeout: 8 });
    try {
      await conn.connect();
      const rows: Row[] = await conn.write('/ip/hotspot/active/print');
      return rows.map((r) => ({
        user: r.user ?? '',
        address: r.address ?? null,
        mac: r['mac-address'] ?? null,
        uptime: r.uptime ?? null,
        bytesIn: toNum(r['bytes-in']),
        bytesOut: toNum(r['bytes-out']),
        loginBy: r['login-by'] ?? null,
      }));
    } finally {
      conn.close().catch(() => undefined);
    }
  }
}