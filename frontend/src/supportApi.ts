import { ApiError, request } from './api';

const API = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api/v1';

export type Side = 'admin' | 'area';
export type AttachmentKind = 'image' | 'audio';

export interface ChatMessage {
  id: number;
  from: Side;
  text: string | null;
  at: string;
  attachment: { id: string; kind: AttachmentKind; durationMs: number | null } | null;
}

export interface ChatPage {
  items: ChatMessage[];
  peerReadId: number;
}

export interface ThreadItem {
  areaId: string;
  name: string;
  isActive: boolean;
  unread: number;
  lastAt: string | null;
  lastFrom: Side | null;
  lastText: string | null;
  lastKind: AttachmentKind | null;
}

export const attachmentUrl = (id: string): string => `${API}/support/attachments/${id}`;

export function getUnread(): Promise<{ unread: number }> {
  return request<{ unread: number }>('/support/unread');
}

export function listThreads(): Promise<ThreadItem[]> {
  return request<ThreadItem[]>('/support/threads');
}

export function getMessages(areaId: string, after?: number): Promise<ChatPage> {
  const qs = after === undefined ? '' : `?after=${after}`;
  return request<ChatPage>(`/support/areas/${areaId}/messages${qs}`);
}

export function sendMessage(areaId: string, body: { text?: string; attachmentId?: string }): Promise<ChatMessage> {
  return request<ChatMessage>(`/support/areas/${areaId}/messages`, { method: 'POST', body: JSON.stringify(body) });
}

export async function markRead(areaId: string): Promise<void> {
  await request(`/support/areas/${areaId}/read`, { method: 'POST' });
}

export async function uploadAttachment(
  areaId: string,
  blob: Blob,
  durationMs?: number,
): Promise<{ id: string; kind: AttachmentKind }> {
  const qs = durationMs ? `?duration=${Math.min(600000, Math.round(durationMs))}` : '';
  let res: Response;
  try {
    res = await fetch(`${API}/support/areas/${areaId}/attachments${qs}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': blob.type || 'application/octet-stream' },
      body: blob,
    });
  } catch {
    throw new ApiError(0, 'NETWORK');
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { code?: string } | null;
    throw new ApiError(res.status, body?.code ?? 'UNKNOWN');
  }
  return (await res.json()) as { id: string; kind: AttachmentKind };
}