import { request } from './api';
import type { DeviceItem } from './devicesApi';

const round6 = (n: number): number => Number(n.toFixed(6));

export function updateDeviceLocation(id: string, latitude: number, longitude: number): Promise<DeviceItem> {
  return request<DeviceItem>(`/devices/${id}/location`, {
    method: 'PATCH',
    body: JSON.stringify({ latitude: round6(latitude), longitude: round6(longitude) }),
  });
}

export function createDraft(name: string, latitude: number, longitude: number): Promise<DeviceItem> {
  return request<DeviceItem>('/devices/draft', {
    method: 'POST',
    body: JSON.stringify({ name, latitude: round6(latitude), longitude: round6(longitude) }),
  });
}