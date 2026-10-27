import { Injectable } from '@nestjs/common';
import { execFile } from 'child_process';
import { connect, isIPv4 } from 'net';
import { request as httpRequest } from 'http';
import type { IncomingMessage } from 'http';
import { request as httpsRequest } from 'https';

export interface CheckTarget {
  ip: string;
  method: string;
  port: number;
  protocol: string;
}

export interface CheckResult {
  ok: boolean;
  latencyMs: number | null;
  error: string | null;
}

const TIMEOUT_MS = 3000;
const fail = (error: string): CheckResult => ({ ok: false, latencyMs: null, error });

// Never probe loopback, "this host", link-local or multicast addresses.
function isBlocked(ip: string): boolean {
  const [a, b] = ip.split('.').map(Number);
  return a === 0 || a === 127 || a >= 224 || (a === 169 && b === 254);
}

export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array<R>(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

@Injectable()
export class CheckerService {
  run(t: CheckTarget): Promise<CheckResult> {
    if (!isIPv4(t.ip) || isBlocked(t.ip)) return Promise.resolve(fail('BLOCKED_TARGET'));
    if (t.method === 'tcp') return this.tcp(t.ip, t.port);
    if (t.method === 'http') return this.http(t);
    return this.ping(t.ip);
  }

  private ping(ip: string): Promise<CheckResult> {
    const windows = process.platform === 'win32';
    const args = windows
      ? ['-n', '1', '-w', String(TIMEOUT_MS), ip]
      : ['-c', '1', '-W', String(Math.ceil(TIMEOUT_MS / 1000)), ip];
    const started = Date.now();
    return new Promise((resolve) => {
      execFile('ping', args, { timeout: TIMEOUT_MS + 2000, windowsHide: true }, (_error, stdout) => {
        const out = String(stdout);
        // Windows may exit with 0 on "host unreachable"; a real reply always carries a TTL.
        if (!/ttl=/i.test(out)) return resolve(fail('NO_REPLY'));
        const m = /time[=<]\s*([\d.]+)\s*ms/i.exec(out);
        resolve({ ok: true, latencyMs: m ? Math.round(Number(m[1])) : Date.now() - started, error: null });
      });
    });
  }

  private tcp(ip: string, port: number): Promise<CheckResult> {
    const started = Date.now();
    return new Promise((resolve) => {
      const socket = connect({ host: ip, port, timeout: TIMEOUT_MS });
      const done = (r: CheckResult): void => {
        socket.destroy();
        resolve(r);
      };
      socket.once('connect', () => done({ ok: true, latencyMs: Date.now() - started, error: null }));
      socket.once('timeout', () => done(fail('TIMEOUT')));
      socket.once('error', (e: NodeJS.ErrnoException) => done(fail(e.code ?? 'ERROR')));
    });
  }

  // Any HTTP answer means the device is alive. No credentials are ever sent.
  private http(t: CheckTarget): Promise<CheckResult> {
    const started = Date.now();
    return new Promise((resolve) => {
      const base = { host: t.ip, port: t.port, method: 'GET', path: '/', timeout: TIMEOUT_MS };
      const onResponse = (res: IncomingMessage): void => {
        res.resume();
        resolve({ ok: true, latencyMs: Date.now() - started, error: null });
        req.destroy();
      };
      const req =
        t.protocol === 'https'
          ? httpsRequest({ ...base, rejectUnauthorized: false }, onResponse)
          : httpRequest(base, onResponse);
      req.once('timeout', () => {
        req.destroy();
        resolve(fail('TIMEOUT'));
      });
      req.once('error', (e: NodeJS.ErrnoException) => resolve(fail(e.code ?? 'ERROR')));
      req.end();
    });
  }
}