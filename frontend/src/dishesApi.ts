import { request } from './api';

export type DishKind = 'send' | 'receive';

export interface Dish {
  id: string;
  kind: DishKind;
  name: string;
  areaId: string | null;
  areaName: string | null;
  accountName: string | null;
  lineNumber: string | null;
  packageGb: number | null;
  usedGb: number;
  renewalDate: string | null;
  daysLeft: number | null;
  notes: string | null;
  createdAt: string;
}

export interface DishInput {
  kind: DishKind;
  name: string;
  areaId: string | null;
  accountName: string | null;
  lineNumber: string | null;
  packageGb: number | null;
  usedGb: number;
  renewalDate: string | null;
  notes: string | null;
}

export function listDishes(kind: DishKind): Promise<Dish[]> {
  return request<Dish[]>(`/dishes?kind=${kind}`);
}

export function createDish(body: DishInput): Promise<Dish> {
  return request<Dish>('/dishes', { method: 'POST', body: JSON.stringify(body) });
}

export function updateDish(id: string, body: DishInput): Promise<Dish> {
  return request<Dish>(`/dishes/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
}

export async function deleteDish(id: string): Promise<void> {
  await request(`/dishes/${id}`, { method: 'DELETE' });
}