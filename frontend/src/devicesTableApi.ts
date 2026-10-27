import { ApiError, request } from './api';
import type { DeviceItem } from './devicesApi';
import { downloadBlob } from './tableTools';

const API = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api/v1';

export type DeviceStatus = 'online' | 'offline' | 'unchecked' | 'draft';

export interface DeviceRow extends DeviceItem {
  status: DeviceStatus;
  lastCheckAt: string | null;
  latencyMs: number | null;
  notifyEnabled?: boolean;
}

export interface DeviceRowsPage {
  items: DeviceRow[];
  total: number;
  page: number;
  pageSize: number;
}

export interface TableParams {
  q?: string;
  areaId?: string;
  serverId?: string;
  status?: string;
  sort: string;
  dir: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export function listDeviceRows(p: TableParams): Promise<DeviceRowsPage> {
  const qs = new URLSearchParams();
  if (p.q) qs.set('q', p.q);
  if (p.areaId) qs.set('areaId', p.areaId);
  if (p.serverId) qs.set('serverId', p.serverId);
  if (p.status) qs.set('status', p.status);
  qs.set('sort', p.sort);
  qs.set('dir', p.dir);
  qs.set('page', String(p.page));
  qs.set('pageSize', String(p.pageSize));
  return request<DeviceRowsPage>(`/devices?${qs.toString()}`);
}

export interface CheckReply {
  checked: number;
  total: number | null;
  nextAfter: string | null;
  results: Array<{ id: string; status: 'online' | 'offline'; latencyMs: number | null; error: string | null }>;
}

export function checkDevices(body: { ids?: string[]; afterId?: string; batch?: number }): Promise<CheckReply> {
  return request<CheckReply>('/devices/check', { method: 'POST', body: JSON.stringify(body) });
}

export async function setNotify(ids: string[], enabled: boolean): Promise<void> {
  await request('/devices/notify', { method: 'POST', body: JSON.stringify({ ids, enabled }) });
}

export async function deleteDevices(ids: string[]): Promise<number> {
  const r = await request<{ deleted: number }>('/devices/delete-many', {
    method: 'POST',
    body: JSON.stringify({ ids }),
  });
  return r.deleted;
}

export async function downloadExport(): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${API}/devices/export`, { credentials: 'include' });
  } catch {
    throw new ApiError(0, 'NETWORK');
  }
  if (!res.ok) throw new ApiError(res.status, 'EXPORT_FAILED');
  const day = new Date().toISOString().slice(0, 10);
  downloadBlob(await res.blob(), `wantik-devices-${day}.csv`);
}

export interface ImportRow {
  name?: string;
  identifier?: string;
  ipAddress?: string;
  area?: string;
  server?: string;
  deviceType?: string;
  latitude?: string;
  longitude?: string;
  protocol?: string;
  port?: string;
  checkMethod?: string;
  notes?: string;
}

export interface ImportIssue {
  row: number;
  field: string;
  code: string;
}

export type ImportReply = { ok: true; created: number } | { ok: false; errors: ImportIssue[]; total: number };

export async function importDevices(rows: ImportRow[]): Promise<ImportReply> {
  let res: Response;
  try {
    res = await fetch(`${API}/devices/import`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rows }),
    });
  } catch {
    throw new ApiError(0, 'NETWORK');
  }
  if (res.ok) {
    const d = (await res.json()) as { created: number };
    return { ok: true, created: d.created };
  }
  const body = (await res.json().catch(() => null)) as { code?: string; errors?: ImportIssue[]; total?: number } | null;
  if (res.status === 422 && body?.code === 'IMPORT_INVALID') {
    return { ok: false, errors: body.errors ?? [], total: body.total ?? 0 };
  }
  throw new ApiError(res.status, body?.code ?? 'UNKNOWN');
}