import { request } from './api';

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

export function listClients(): Promise<ClientsReply> {
  return request<ClientsReply>('/clients');
}