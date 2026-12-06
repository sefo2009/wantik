import { request } from './api';

export interface AreaGeo {
  id: string;
  name: string;
  centerLat: number | null;
  centerLng: number | null;
  zoom: number;
}

export const listAreasGeo = (): Promise<AreaGeo[]> => request<AreaGeo[]>('/areas/geo');

export async function saveAreaView(id: string, lat: number, lng: number, zoom: number): Promise<void> {
  await request(`/areas/geo/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)), zoom: Math.round(zoom) }),
  });
}