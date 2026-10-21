const API = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api/v1';

export interface SessionUser {
  id: string;
  username: string;
  role: string;
  areaId: string | null;
  locale: string;
}

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

export async function login(
  username: string,
  password: string,
  remember: boolean,
): Promise<SessionUser> {
  let res: Response;
  try {
    res = await fetch(`${API}/auth/login`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, remember }),
    });
  } catch {
    throw new ApiError(0, 'NETWORK');
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { code?: string } | null;
    throw new ApiError(res.status, body?.code ?? 'UNKNOWN');
  }
  const data = (await res.json()) as { user: SessionUser };
  return data.user;
}

export async function me(): Promise<SessionUser | null> {
  try {
    const res = await fetch(`${API}/auth/me`, { credentials: 'include' });
    if (!res.ok) return null;
    const data = (await res.json()) as { user?: SessionUser };
    return data.user ?? null;
  } catch {
    return null;
  }
}

export async function logout(): Promise<void> {
  try {
    await fetch(`${API}/auth/logout`, { method: 'POST', credentials: 'include' });
  } catch {
    /* the cookie is cleared by the server; ignore network errors */
  }
}