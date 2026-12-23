/** Punto único para resolver la API; VITE_API_URL se define al compilar. */
const API_ROOT = (import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8002').replace(/\/$/, '');

/**
 * Token de la sesión activa. Lo fija AuthProvider; las rutas públicas lo usan
 * para devolver más datos con sesión (pronósticos completos).
 */
let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function apiUrl(path: string): string {
  return `${API_ROOT}${path.startsWith('/') ? path : `/${path}`}`;
}

export async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  if (import.meta.env.VITE_DEMO === 'true') {
    const { demoResponse } = await import('./demoApi');
    return demoResponse(path) as T;
  }
  const headers = new Headers(init?.headers);
  if (authToken && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${authToken}`);
  const response = await fetch(apiUrl(path), { ...init, headers });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const detail = body && typeof body === 'object' && 'detail' in body
      ? (body as { detail: unknown }).detail
      : null;
    throw new Error(typeof detail === 'string' ? detail : `Error ${response.status}`);
  }
  return response.json() as Promise<T>;
}
