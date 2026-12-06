import { ApiError, request } from './api';
import type { CardsText } from './cardsText';

const API = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api/v1';

export interface CardServer {
  id: string;
  name: string;
  ipAddress: string | null;
  writeReady: boolean;
  verifiedAt: string | null;
}

export interface WriteCode {
  username: string;
  script: string;
}

export interface CardPackage {
  id: string;
  name: string;
  profileName: string;
  routerProfile: string;
  price: number;
  downloadMbps: number | null;
  uploadMbps: number | null;
  sharedUsers: number;
  quotaMb: number | null;
  uptimeHours: number | null;
  macCookie: boolean;
  macCookieDays: number | null;
  notes: string | null;
  createdAt: string;
}

export interface PackageInput {
  name: string;
  profileName: string;
  price: number;
  downloadMbps: number | null;
  uploadMbps: number | null;
  sharedUsers: number;
  quotaMb: number | null;
  uptimeHours: number | null;
  macCookie: boolean;
  macCookieDays: number | null;
  notes: string | null;
}

export type ElementKey = 'title' | 'username' | 'password' | 'price';

export interface LayoutEl {
  visible: boolean;
  x: number;
  y: number;
  size: number;
  color: string;
  weight: 'normal' | 'bold';
  font: string;
}

export interface Layout {
  title: LayoutEl & { text: string };
  username: LayoutEl;
  password: LayoutEl;
  price: LayoutEl & { suffix: string };
}

export const FONTS = ['Cairo', 'Inter', 'Arial', 'Tahoma', 'Courier New'];

export const DEFAULT_LAYOUT: Layout = {
  title: { visible: true, x: 50, y: 16, size: 11, color: '#0b6e55', weight: 'bold', font: 'Cairo', text: 'WANTIK' },
  username: { visible: true, x: 50, y: 46, size: 16, color: '#1d2b26', weight: 'bold', font: 'Courier New' },
  password: { visible: true, x: 50, y: 66, size: 14, color: '#3d4d46', weight: 'normal', font: 'Courier New' },
  price: { visible: true, x: 88, y: 88, size: 10, color: '#b45e06', weight: 'bold', font: 'Cairo', suffix: '' },
};

export interface Design {
  id: string;
  name: string;
  widthMm: number;
  heightMm: number;
  bgColor: string;
  hasBackground: boolean;
  layout: Layout;
  updatedAt: string;
}

export interface DesignInput {
  name: string;
  widthMm: number;
  heightMm: number;
  bgColor: string;
  layout: Layout;
}

export const listCardServers = (): Promise<CardServer[]> => request<CardServer[]>('/cards/servers');

export const getWriteCode = (id: string, systemIp: string): Promise<WriteCode> =>
  request<WriteCode>(`/cards/servers/${id}/install`, { method: 'POST', body: JSON.stringify({ systemIp }) });

export const testCardServer = (id: string): Promise<{ identity: string | null }> =>
  request<{ identity: string | null }>(`/cards/servers/${id}/test`, { method: 'POST' });

export const listPackages = (): Promise<CardPackage[]> => request<CardPackage[]>('/cards/packages');

export const createPackage = (b: PackageInput): Promise<CardPackage> =>
  request<CardPackage>('/cards/packages', { method: 'POST', body: JSON.stringify(b) });

export const updatePackage = (id: string, b: PackageInput): Promise<CardPackage> =>
  request<CardPackage>(`/cards/packages/${id}`, { method: 'PATCH', body: JSON.stringify(b) });

export async function deletePackage(id: string): Promise<void> {
  await request(`/cards/packages/${id}`, { method: 'DELETE' });
}

export const syncPackage = (id: string, serverId: string): Promise<{ result: 'created' | 'updated'; routerProfile: string }> =>
  request(`/cards/packages/${id}/sync`, { method: 'POST', body: JSON.stringify({ serverId }) });

export const listDesigns = (): Promise<Design[]> => request<Design[]>('/cards/designs');

export const createDesign = (b: DesignInput): Promise<Design> =>
  request<Design>('/cards/designs', { method: 'POST', body: JSON.stringify(b) });

export const updateDesign = (id: string, b: DesignInput): Promise<Design> =>
  request<Design>(`/cards/designs/${id}`, { method: 'PATCH', body: JSON.stringify(b) });

export async function deleteDesign(id: string): Promise<void> {
  await request(`/cards/designs/${id}`, { method: 'DELETE' });
}

export async function removeBackground(id: string): Promise<void> {
  await request(`/cards/designs/${id}/background`, { method: 'DELETE' });
}

export const backgroundUrl = (id: string, version: string): string =>
  `${API}/cards/designs/${id}/background?v=${encodeURIComponent(version)}`;

export async function uploadBackground(id: string, blob: Blob): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${API}/cards/designs/${id}/background`, {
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
}

// A phone picture can be several megabytes, so it is shrunk before upload.
export async function shrinkImage(file: File, maxSide = 1600): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), 'image/jpeg', 0.85);
  });
}

export function cardsError(err: unknown, c: CardsText): string {
  if (err instanceof ApiError) {
    const extra = err.detail ? ` (${err.detail})` : '';
    switch (err.code) {
      case 'PACKAGE_NAME_TAKEN':
        return c.nameTaken;
      case 'PROFILE_NAME_TAKEN':
        return c.profileTaken;
      case 'WRITE_NOT_READY':
        return c.writeNotReady;
      case 'SERVER_IP_MISSING':
        return c.noServerIp;
      case 'ROUTER_UNREACHABLE':
        return `${c.routerUnreachable}${extra}`;
      case 'ROUTER_AUTH_FAILED':
        return `${c.routerAuth}${extra}`;
      case 'ROUTER_NO_PERMISSION':
        return `${c.routerPermission}${extra}`;
      case 'ROUTER_ERROR':
        return `${c.routerError}${extra}`;
      default:
    }
    if (err.status === 400) return c.badInput;
    if (err.status === 403) return c.forbidden;
    if (err.status === 0) return c.network;
  }
  return c.generic;
}