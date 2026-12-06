import { ApiError, request } from './api';
import { downloadBlob } from './tableTools';

const API = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api/v1';

export interface Batch {
  id: string;
  number: number;
  serverId: string;
  serverName: string;
  areaId: string | null;
  areaName: string | null;
  packageId: string;
  packageName: string;
  designId: string | null;
  cardType: 'userpass' | 'useronly';
  usernameDigits: number;
  passwordDigits: number | null;
  price: number;
  total: number;
  status: 'pending' | 'ready' | 'partial';
  unused: number;
  active: number;
  expired: number;
  unpushed: number;
  checkedAt: string | null;
  createdAt: string;
}

export interface BatchInput {
  serverId: string;
  areaId?: string;
  packageId: string;
  designId?: string;
  cardType: 'userpass' | 'useronly';
  usernameDigits: number;
  passwordDigits?: number;
  count: number;
  price?: number;
}

export interface BatchResult {
  id: string;
  number: number;
  total: number;
  pushed: number;
  status: string;
  pushError: string | null;
    pushDetail: string | null;
}

export const batchCode = (n: number): string => `B-${String(n).padStart(5, '0')}`;

export const listBatches = (): Promise<Batch[]> => request<Batch[]>('/cards/batches');

export const createBatch = (b: BatchInput): Promise<BatchResult> =>
  request<BatchResult>('/cards/batches', { method: 'POST', body: JSON.stringify(b) });

export const refreshBatches = (batchId?: string): Promise<{ updated: number; failed: number }> =>
  request('/cards/batches/refresh', { method: 'POST', body: JSON.stringify(batchId ? { batchId } : {}) });

export const pushBatch = (id: string): Promise<{ pushed: number }> =>
  request(`/cards/batches/${id}/push`, { method: 'POST' });

export async function deleteBatch(id: string, removeFromRouter: boolean): Promise<void> {
  await request(`/cards/batches/${id}${removeFromRouter ? '?router=1' : ''}`, { method: 'DELETE' });
}

export async function exportBatch(b: Batch): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${API}/cards/batches/${b.id}/export`, { credentials: 'include' });
  } catch {
    throw new ApiError(0, 'NETWORK');
  }
  if (!res.ok) throw new ApiError(res.status, 'EXPORT_FAILED');
  downloadBlob(await res.blob(), `wantik-cards-${batchCode(b.number)}.csv`);
}

export interface BatchCards {
  number: number;
  price: number;
  designId: string | null;
  cardType: 'userpass' | 'useronly';
  cards: Array<{ serial: number; username: string; password: string | null }>;
}

export const getBatchCards = (id: string): Promise<BatchCards> => request<BatchCards>(`/cards/batches/${id}/cards`);