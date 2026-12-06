import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { isIPv4 } from 'net';
import { randomBytes } from 'crypto';
import { AuditService } from '../audit/audit.service';
import { CryptoService } from '../crypto/crypto.service';
import { HotspotService, routerError } from './hotspot.service';

export interface CardServer {
  id: string;
  name: string;
  ipAddress: string | null;
  writeReady: boolean;
  verifiedAt: string | null;
}

export interface RouterCreds {
  host: string;
  port: number;
  user: string;
  password: string;
}

interface Row {
  id: string;
  name: string;
  ip: string | null;
  ready: boolean;
  verified_at: string | null;
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
const randomPassword = (length = 24): string =>
  Array.from(randomBytes(length), (b) => ALPHABET[b % ALPHABET.length]).join('');

// Safe to run more than once: it creates the control user, or updates its group and password.
// The group includes ftp and sensitive so the backups can be downloaded; FTP is limited to the system IP.
function buildScript(password: string, systemIp: string): string {
  return [
    ':if ([:len [/user group find name=wantik-rw]] = 0) do={ /user group add name=wantik-rw policy=read,write,api,ftp,sensitive comment="WANTIK cards" } else={ /user group set [find name=wantik-rw] policy=read,write,api,ftp,sensitive }',
    `:if ([:len [/user find name=wantik-rw]] = 0) do={ /user add name=wantik-rw group=wantik-rw password="${password}" address=${systemIp}/32 comment="WANTIK cards" } else={ /user set [find name=wantik-rw] group=wantik-rw password="${password}" address=${systemIp}/32 }`,
    '/ip service enable api',
    `/ip service set ftp disabled=no address=${systemIp}/32`,
  ].join('\n');
}

const notFound = () => new NotFoundException({ code: 'NOT_FOUND', message: 'Server not found.' });
const invalid = (code: string, message: string) => new UnprocessableEntityException({ code, message });

@Injectable()
export class CardServersService {
  constructor(
    private readonly db: DataSource,
    private readonly audit: AuditService,
    private readonly crypto: CryptoService,
    private readonly hotspot: HotspotService,
  ) {}

  async list(): Promise<CardServer[]> {
    const rows: Row[] = await this.db.query(
      `SELECT s.id, s.name, host(s.ip_address) AS ip, (w.server_id IS NOT NULL) AS ready, w.verified_at
       FROM servers s
       LEFT JOIN server_write_credentials w ON w.server_id = s.id
       WHERE s.deleted_at IS NULL
       ORDER BY lower(s.name)`,
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      ipAddress: r.ip,
      writeReady: r.ready,
      verifiedAt: r.verified_at,
    }));
  }

  async credsFor(id: string): Promise<RouterCreds> {
    const rows: Array<{ ip: string | null; api_port: number | null; username: string | null; password_enc: string | null }> =
      await this.db.query(
        `SELECT host(s.ip_address) AS ip, s.api_port, w.username, w.password_enc
         FROM servers s
         LEFT JOIN server_write_credentials w ON w.server_id = s.id
         WHERE s.id = $1 AND s.deleted_at IS NULL`,
        [id],
      );
    const r = rows[0];
    if (!r) throw notFound();
    if (!r.ip) throw invalid('SERVER_IP_MISSING', 'Set the router IP address first.');
    if (!r.username || !r.password_enc) throw invalid('WRITE_NOT_READY', 'Activate card control for this server first.');
    return { host: r.ip, port: r.api_port ?? 8728, user: r.username, password: this.crypto.decrypt(r.password_enc) };
  }

  async installCode(id: string, systemIp: string, actorId: string | null, ip: string | null) {
    if (!isIPv4(systemIp)) throw invalid('SYSTEM_IP_INVALID', 'Invalid IP address.');
    const rows: Array<{ ip: string | null }> = await this.db.query(
      `SELECT host(ip_address) AS ip FROM servers WHERE id = $1 AND deleted_at IS NULL`,
      [id],
    );
    if (!rows[0]) throw notFound();
    if (!rows[0].ip) throw invalid('SERVER_IP_MISSING', 'Set the router IP address first.');

    const password = randomPassword();
    await this.db.query(
      `INSERT INTO server_write_credentials (server_id, username, password_enc, verified_at)
       VALUES ($1, 'wantik-rw', $2, NULL)
       ON CONFLICT (server_id) DO UPDATE
       SET username = EXCLUDED.username, password_enc = EXCLUDED.password_enc, verified_at = NULL, updated_at = now()`,
      [id, this.crypto.encrypt(password)],
    );
    await this.audit.log(actorId, 'server_write_code', 'server', id, ip, { systemIp });
    return { username: 'wantik-rw', script: buildScript(password, systemIp) };
  }

  async test(id: string, actorId: string | null, ip: string | null): Promise<{ identity: string | null }> {
    const c = await this.credsFor(id);
    let identity: string | null;
    try {
      identity = await this.hotspot.identity(c.host, c.port, c.user, c.password);
    } catch (e) {
      await this.audit.log(actorId, 'server_write_test_failed', 'server', id, ip);
      throw routerError(e);
    }
    await this.db.query(`UPDATE server_write_credentials SET verified_at = now() WHERE server_id = $1`, [id]);
    await this.audit.log(actorId, 'server_write_test_ok', 'server', id, ip);
    return { identity };
  }
}