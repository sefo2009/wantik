import { ApiError, request } from './api';
import type { DevicesText } from './devicesText';

export interface DeviceItem {
  id: string;
  name: string;
  areaId: string;
  areaName: string;
  latitude: number;
  longitude: number;
  deviceType: string | null;
  isDraft: boolean;
  notes: string | null;
  ipAddress?: string | null;
  serverId?: string | null;
  serverName?: string | null;
  groupId?: string | null;
  groupName?: string | null;
  protocol?: string;
  port?: number;
  checkMethod?: string;
  winboxPort?: number;
  apiMode?: string;
  apiPort?: number | null;
}

export interface DeviceInput {
  name: string;
  ipAddress: string;
  areaId: string;
  serverId: string | null;
  groupId: string | null;
  latitude: number;
  longitude: number;
  deviceType: string | null;
  protocol: string;
  port: number;
  checkMethod: string;
  winboxPort: number;
  apiMode: string;
  apiPort: number | null;
}

export function createDevice(body: DeviceInput): Promise<DeviceItem> {
  return request<DeviceItem>('/devices', { method: 'POST', body: JSON.stringify(body) });
}

export function updateDevice(id: string, body: DeviceInput): Promise<DeviceItem> {
  return request<DeviceItem>(`/devices/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
}

export async function deleteDevice(id: string): Promise<void> {
  await request(`/devices/${id}`, { method: 'DELETE' });
}

export function deviceError(err: unknown, x: DevicesText): string {
  if (err instanceof ApiError) {
    if (err.status === 400) return x.badInput;
    if (err.status === 403) return x.forbidden;
    if (err.status === 404) return x.notFound;
    if (err.status === 422) return x.invalidRef;
    if (err.status === 0) return x.network;
  }
  return x.generic;
}