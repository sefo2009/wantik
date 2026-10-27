import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CryptoService } from '../crypto/crypto.service';
import { mapLimit } from '../devices/checker.service';
import { RouterosService } from '../servers/routeros.service';

export interface ClientItem {
  user: string;
  address: string | null;
  mac: string | null;
  uptime: string | null;
  bytesIn: number;
  bytesOut: number;
  loginBy: string | null;
  serverId: string;
  serverName: string;
}

export interface ClientsReply {
  items: ClientItem[];
  serversRead: number;
  serversFailed: number;
  serversSkipped: number;
}

interface ServerRow {
  id: string;
  name: string;
  ip: string;
  api_port: number | null;
  username: string;
  password_enc: string;
}

@Injectable()
export class ClientsService {
  constructor(
    private readonly db: DataSource,
    private readonly crypto: CryptoService,
    private readonly router: RouterosService,
  ) {}

  async list(): Promise<ClientsReply> {
    const rows: ServerRow[] = await this.db.query(
      `SELECT s.id, s.name, host(s.ip_address) AS ip, s.api_port, c.username, c.password_enc
       FROM servers s
       JOIN server_credentials c ON c.server_id = s.id
       WHERE s.deleted_at IS NULL AND s.api_mode = 'api' AND s.ip_address IS NOT NULL`,
    );
    const total: Array<{ n: string }> = await this.db.query(
      `SELECT count(*) AS n FROM servers WHERE deleted_at IS NULL`,
    );

    const results = await mapLimit(rows, 5, async (s) => {
      try {
        const list = await this.router.hotspotClients(s.ip, s.api_port ?? 8728, s.username, this.crypto.decrypt(s.password_enc));
        return list.map<ClientItem>((c) => ({ ...c, serverId: s.id, serverName: s.name }));
      } catch {
        return null;
      }
    });

    const items = results.flatMap((r) => r ?? []);
    const failed = results.filter((r) => r === null).length;
    return {
      items,
      serversRead: rows.length - failed,
      serversFailed: failed,
      serversSkipped: Number(total[0].n) - rows.length,
    };
  }
}