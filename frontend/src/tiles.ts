import * as L from 'leaflet';

export const TILE_SOURCE: 'standard' | 'google' = 'google';

export type BaseLayer = 'street' | 'satellite';

const URLS = {
  standard: {
    street: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    satellite: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    labels: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
  },
  google: {
    street: 'https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
    satellite: 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',
  },
} as const;

export function makeBase(layer: BaseLayer): L.TileLayer[] {
  if (TILE_SOURCE === 'google') {
    return [L.tileLayer(URLS.google[layer], { maxZoom: 20, attribution: '© Google' })];
  }
  if (layer === 'street') {
    return [L.tileLayer(URLS.standard.street, { maxZoom: 19, attribution: '© OpenStreetMap contributors' })];
  }
  return [
    L.tileLayer(URLS.standard.satellite, { maxZoom: 19, attribution: 'Tiles © Esri' }),
    L.tileLayer(URLS.standard.labels, { maxZoom: 19 }),
  ];
}

export function layerLabel(layer: BaseLayer, lang: 'ar' | 'en'): string {
  if (TILE_SOURCE === 'google') return layer === 'street' ? 'Google Streets' : 'Google Satellite';
  if (lang === 'ar') return layer === 'street' ? 'خريطة' : 'أقمار صناعية';
  return layer === 'street' ? 'Map' : 'Satellite';
}