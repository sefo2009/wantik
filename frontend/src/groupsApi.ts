import { request } from './api';

export interface GroupItem {
  id: string;
  name: string;
  serverId: string | null;
  serverName: string | null;
  deviceCount: number;
  createdAt: string;
}

export function listGroups(): Promise<GroupItem[]> {
  return request<GroupItem[]>('/groups');
}

export function createGroup(name: string, serverId: string | null): Promise<GroupItem> {
  return request<GroupItem>('/groups', { method: 'POST', body: JSON.stringify({ name, serverId }) });
}

export function updateGroup(id: string, name: string, serverId: string | null): Promise<GroupItem> {
  return request<GroupItem>(`/groups/${id}`, { method: 'PATCH', body: JSON.stringify({ name, serverId }) });
}

export async function deleteGroup(id: string): Promise<void> {
  await request(`/groups/${id}`, { method: 'DELETE' });
}