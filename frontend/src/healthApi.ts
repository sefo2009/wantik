import { request } from './api';

export type Level = 'ok' | 'warn' | 'fail';

export interface HealthItem {
  key: string;
  level: Level;
  info?: string;
}

export const getHealth = (): Promise<HealthItem[]> => request<HealthItem[]>('/health');

export const checkServer = (id: string): Promise<HealthItem[]> =>
  request<HealthItem[]>(`/health/servers/${id}`, { method: 'POST' });