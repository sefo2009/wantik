import { request } from './api';
import type { ServerItem } from './serversApi';

export interface ServerRow extends ServerItem {
  notifyEnabled: boolean;
  status: 'online' | 'offline' | 'unchecked';
  lastCheckAt: string | null;
  installState: 'none' | 'pending' | 'installed';
}

export interface InstallResult {
  username: string;
  script: string;
}

export interface CheckSummary {
  checked: number;
  online: number;
  offline: number;
}

export function listServerRows(): Promise<ServerRow[]> {
  return request<ServerRow[]>('/servers/overview');
}

export function checkServers(): Promise<CheckSummary> {
  return request<CheckSummary>('/servers/check', { method: 'POST' });
}

export async function setServerNotify(id: string, enabled: boolean): Promise<void> {
  await request(`/servers/${id}/notify`, { method: 'POST', body: JSON.stringify({ enabled }) });
}

export function getInstallCode(id: string, systemIp: string): Promise<InstallResult> {
  return request<InstallResult>(`/servers/${id}/install`, { method: 'POST', body: JSON.stringify({ systemIp }) });
}