import { request } from './api';

export interface FieldSummary {
  areaName: string | null;
  total: number;
  online: number;
  offline: number;
  faults: number;
}

export interface FieldDevice {
  id: string;
  name: string;
  status: 'online' | 'offline' | 'unchecked' | 'draft';
  latencyMs: number | null;
  latitude: number;
  longitude: number;
  lastCheckAt: string | null;
}

export const getFieldSummary = (): Promise<FieldSummary> => request<FieldSummary>('/field/summary');
export const getFieldDevices = (): Promise<FieldDevice[]> => request<FieldDevice[]>('/field/devices');