import { request } from './api';

export interface ServerItem {
  id: string;
  name: string;
  description: string | null;
  deviceCount: number;
  createdAt: string;
}

export function listServers(): Promise<ServerItem[]> {
  return request<ServerItem[]>('/servers');
}

export function createServer(name: string, description: string): Promise<ServerItem> {
  return request<ServerItem>('/servers', {
    method: 'POST',
    body: JSON.stringify({ name, description: description || undefined }),
  });
}

export function updateServer(id: string, name: string, description: string): Promise<ServerItem> {
  return request<ServerItem>(`/servers/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ name, description: description || undefined }),
  });
}

export async function deleteServer(id: string): Promise<void> {
  await request(`/servers/${id}`, { method: 'DELETE' });
}