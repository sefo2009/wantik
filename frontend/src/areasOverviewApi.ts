import { request } from './api';
import type { Area } from './api';

export interface AreaOverview extends Area {
  lastLoginAt: string | null;
  deviceCount: number;
  online: number;
  offline: number;
  unchecked: number;
  draft: number;
}

export function listAreaOverview(): Promise<AreaOverview[]> {
  return request<AreaOverview[]>('/areas/overview');
}