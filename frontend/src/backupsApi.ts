import { ApiError, request } from './api';
import { downloadBlob } from './tableTools';

const API = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api/v1';

export interface BackupServer {
  id: string;
  name: string;
  ipAddress: string | null;
  ready: boolean;
  enabled: boolean;
  intervalHours: number;
  lastRunAt: string | null;
  lastStatus: 'ok' | 'failed' | null;
  lastError: string | null;
  backupCount: number;
  lastBackupAt: string | null;
}

export interface BackupItem {
  id: string;
  serverId: string;
  serverName: string;
  filename: string;
  sizeBytes: number;
  source: 'auto' | 'manual';
  sentTelegram: boolean;
  createdAt: string;
}

export const listBackupServers = (): Promise<BackupServer[]> => request<BackupServer[]>('/backups/servers');
export const listBackups = (): Promise<BackupItem[]> => request<BackupItem[]>('/backups?pageSize=300');

export async function setSchedule(id: string, enabled: boolean, intervalHours: number): Promise<void> {
  await request(`/backups/servers/${id}`, { method: 'PUT', body: JSON.stringify({ enabled, intervalHours }) });
}

export const runBackup = (id: string): Promise<{ id: string; filename: string; sizeBytes: number; sentTelegram: boolean }> =>
  request(`/backups/servers/${id}/run`, { method: 'POST' });

export async function deleteBackup(id: string): Promise<void> {
  await request(`/backups/${id}`, { method: 'DELETE' });
}

export async function downloadBackup(item: BackupItem): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${API}/backups/${item.id}/download`, { credentials: 'include' });
  } catch {
    throw new ApiError(0, 'NETWORK');
  }
  if (!res.ok) throw new ApiError(res.status, 'DOWNLOAD_FAILED');
  downloadBlob(await res.blob(), item.filename);
}