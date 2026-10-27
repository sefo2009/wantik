import { request } from './api';

export interface EventItem {
  id: string;
  status: 'online' | 'offline';
  latencyMs: number | null;
  error: string | null;
  at: string;
  deviceId: string;
  name: string;
  ip: string | null;
  serverName: string | null;
  areaName: string;
}

export interface EventsPage {
  items: EventItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface EventParams {
  q?: string;
  status?: string;
  sort: string;
  dir: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export function listEvents(p: EventParams): Promise<EventsPage> {
  const qs = new URLSearchParams();
  if (p.q) qs.set('q', p.q);
  if (p.status) qs.set('status', p.status);
  qs.set('sort', p.sort);
  qs.set('dir', p.dir);
  qs.set('page', String(p.page));
  qs.set('pageSize', String(p.pageSize));
  return request<EventsPage>(`/monitoring/log?${qs.toString()}`);
}