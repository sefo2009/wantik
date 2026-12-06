import { request } from './api';

export interface TelegramStatus {
  configured: boolean;
  botUsername: string | null;
  linked: boolean;
  chatName: string | null;
  enabled: boolean;
  lastError: string | null;
}

export interface LinkCode {
  code: string;
  botUsername: string | null;
  minutes: number;
}

export const getTelegramStatus = (): Promise<TelegramStatus> => request<TelegramStatus>('/telegram/status');
export const createLinkCode = (): Promise<LinkCode> => request<LinkCode>('/telegram/link-code', { method: 'POST' });
export const sendTelegramTest = (): Promise<{ ok: true }> => request<{ ok: true }>('/telegram/test', { method: 'POST' });

export async function setTelegramEnabled(enabled: boolean): Promise<void> {
  await request('/telegram/enabled', { method: 'POST', body: JSON.stringify({ enabled }) });
}

export async function unlinkTelegram(): Promise<void> {
  await request('/telegram/unlink', { method: 'POST' });
}