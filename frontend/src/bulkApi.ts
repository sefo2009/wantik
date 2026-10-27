import { request } from './api';

export interface BulkInput {
  areaId: string;
  serverId?: string;
  groupId?: string;
  startIp: string;
  endIp: string;
  namePrefix: string;
  startNumber: number;
  latitude: number;
  longitude: number;
  deviceType?: string;
  protocol: string;
  port: number;
  checkMethod: string;
}

export interface BulkResult {
  created: number;
  skipped: number;
  firstIp: string;
  lastIp: string;
}

export function bulkCreate(body: BulkInput): Promise<BulkResult> {
  return request<BulkResult>('/devices/bulk', { method: 'POST', body: JSON.stringify(body) });
}