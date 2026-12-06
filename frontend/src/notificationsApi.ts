import { request } from './api';

export interface NotificationItem {
  id: number;
  kind: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  body: string | null;
  refType: string | null;
  refId: string | null;
  createdAt: string;
  read: boolean;
}

export interface NotificationsPage {
  items: NotificationItem[];
  total: number;
  page: number;
  pageSize: number;
}

export function listNotifications(page: number, unreadOnly: boolean): Promise<NotificationsPage> {
  return request<NotificationsPage>(`/notifications?page=${page}&pageSize=30${unreadOnly ? '&unread=1' : ''}`);
}

export function getNotificationsUnread(): Promise<{ unread: number }> {
  return request<{ unread: number }>('/notifications/unread');
}

export async function markNotificationsRead(ids?: number[]): Promise<void> {
  await request('/notifications/read', { method: 'POST', body: JSON.stringify(ids ? { ids } : {}) });
}

export const ALERTS_REFRESH = 'wt-alerts-refresh';
export const refreshAlerts = (): void => {
  window.dispatchEvent(new Event(ALERTS_REFRESH));
};