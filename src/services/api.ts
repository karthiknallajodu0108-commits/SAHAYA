function resolveApiBase(): string {
  const configured = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '')
    .trim()
    .replace(/\/+$/, '');

  if (!configured) return '';

  try {
    const parsed = new URL(configured);
    const isConfiguredLocal =
      parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';

    if (typeof window !== 'undefined') {
      const currentHost = window.location.hostname;
      const isBrowserLocal = currentHost === 'localhost' || currentHost === '127.0.0.1';

      // If the app is running on a hosted HTTPS domain (e.g. Cloud Run / Vercel),
      // never try to call http://localhost:* — route to the same-origin /api backend.
      if (isConfiguredLocal && !isBrowserLocal) {
        return '';
      }

      // If running the unified full-stack server on localhost:3000 while VITE_API_BASE_URL
      // still has a separate port (e.g. localhost:5000), prefer same-origin /api.
      if (isConfiguredLocal && isBrowserLocal && parsed.origin !== window.location.origin) {
        return '';
      }
    }

    return configured;
  } catch {
    return '';
  }
}

const API_BASE = resolveApiBase();

// Session Bearer token held strictly in JavaScript memory (never localStorage or sessionStorage)
let inMemoryAccessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    body?: unknown;
    skipAuth?: boolean;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (!options.skipAuth && inMemoryAccessToken) {
    headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }

  const requestInit: RequestInit = {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  };

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, requestInit);
  } catch (err) {
    // If an external API_BASE failed due to network/CORS, fall back once to same-origin /api
    if (API_BASE) {
      res = await fetch(path, requestInit);
    } else {
      throw new ApiError(
        err instanceof Error ? `Network error: ${err.message}` : 'Unable to reach SAHAYA server.',
        0
      );
    }
  }

  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  if (!res.ok) {
    const errMsg =
      json &&
      typeof json === 'object' &&
      'error' in json &&
      typeof (json as { error: unknown }).error === 'string'
        ? (json as { error: string }).error
        : `Request failed with status ${res.status}`;
    throw new ApiError(errMsg, res.status);
  }

  return json as T;
}
