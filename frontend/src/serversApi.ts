import { request } from './api';

export interface ServerItem {
  id: string;
  name: string;
  description: string | null;
  deviceCount: number;
  ipAddress: string | null;
  winboxPort: number;
  apiMode: string;
  apiPort: number | null;
  apiUsername: string | null;
  hasCredentials: boolean;
  routerosVersion: string | null;
  boardName: string | null;
  routerIdentity: string | null;
  createdAt: string;
}

export interface RouterProbe {
  identity: string | null;
  version: string | null;
  boardName: string | null;
  cpuLoad: number | null;
  uptime: string | null;
  hotspotActive: number | null;
}

export interface ServerInput {
  name: string;
  description?: string;
  ipAddress?: string;
  winboxPort?: number;
  apiMode?: string;
  apiPort?: number;
  apiUsername?: string;
  apiPassword?: string;
}

export function listServers(): Promise<ServerItem[]> {
  return request<ServerItem[]>('/servers');
}

export function createServer(body: ServerInput): Promise<ServerItem> {
  return request<ServerItem>('/servers', { method: 'POST', body: JSON.stringify(body) });
}

export function updateServer(id: string, body: Partial<ServerInput>): Promise<ServerItem> {
  return request<ServerItem>(`/servers/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
}

export async function deleteServer(id: string): Promise<void> {
  await request(`/servers/${id}`, { method: 'DELETE' });
}

export function testServer(id: string): Promise<RouterProbe> {
  return request<RouterProbe>(`/servers/${id}/test`, { method: 'POST' });
}