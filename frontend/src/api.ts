const API = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api/v1';

export interface SessionUser {
  id: string;
  username: string;
  role: string;
  areaId: string | null;
  locale: string;
}

export interface Area {
  id: string;
  name: string;
  isActive: boolean;
  userId: string | null;
  username: string | null;
  createdAt: string;
}

export class ApiError extends Error {
  status: number;
  code: string;
  detail?: string;
  constructor(status: number, code: string, detail?: string) {
    super(code);
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      credentials: 'include',
      ...init,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch {
    throw new ApiError(0, 'NETWORK');
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { code?: string; detail?: string } | null;
    throw new ApiError(res.status, body?.code ?? 'UNKNOWN', typeof body?.detail === 'string' ? body.detail : undefined);
  }
  return (await res.json()) as T;
}

export async function login(username: string, password: string, remember: boolean): Promise<SessionUser> {
  const data = await request<{ user: SessionUser }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password, remember }),
  });
  return data.user;
}

export async function me(): Promise<SessionUser | null> {
  try {
    const data = await request<{ user?: SessionUser }>('/auth/me');
    return data.user ?? null;
  } catch {
    return null;
  }
}

export async function logout(): Promise<void> {
  try {
    await request('/auth/logout', { method: 'POST' });
  } catch {
    /* the cookie is cleared by the server; ignore network errors */
  }
}

export function listAreas(): Promise<Area[]> {
  return request<Area[]>('/areas');
}

export function createArea(name: string, username: string, password: string): Promise<Area> {
  return request<Area>('/areas', {
    method: 'POST',
    body: JSON.stringify({ name, username, password }),
  });
}

export async function resetAreaPassword(id: string, password: string): Promise<void> {
  await request(`/areas/${id}/password`, { method: 'POST', body: JSON.stringify({ password }) });
}

export async function setAreaActive(id: string, active: boolean): Promise<void> {
  await request(`/areas/${id}/active`, { method: 'POST', body: JSON.stringify({ active }) });
}