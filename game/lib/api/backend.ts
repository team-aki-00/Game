import { NextRequest, NextResponse } from 'next/server';
import {
  attachSessionCookie,
  clearSessionCookie,
  getMultiplayerBackendUrl,
  getSessionFromCookies,
  type BffSessionData,
} from '../auth/session';

export interface BackendCallResult<T = unknown> {
  ok: boolean;
  status: number;
  data: T;
  refreshedSession?: BffSessionData;
  clearCookie?: boolean;
}

export async function callMultiplayerBackend<T = unknown>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    accessToken?: string;
    timeoutMs?: number;
  } = {},
): Promise<{ ok: boolean; status: number; data: T }> {
  const baseUrl = getMultiplayerBackendUrl();
  const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 8000);

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (options.accessToken) headers.Authorization = `Bearer ${options.accessToken}`;

    const response = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
      cache: 'no-store',
    });

    const data = (await response.json().catch(() => ({}))) as T;
    return { ok: response.ok, status: response.status, data };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      status: 503,
      data: {
        error: isAbort
          ? 'The multiplayer server timed out. Please try again.'
          : 'Unable to reach the Trailmates Online multiplayer server. Check your internet connection or server availability.',
        code: 'BACKEND_UNREACHABLE',
      } as T,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function callAuthenticatedBackend<T = unknown>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<BackendCallResult<T>> {
  const session = await getSessionFromCookies();
  if (!session) {
    return {
      ok: false,
      status: 401,
      data: { error: 'Please sign in to continue.' } as T,
    };
  }

  let res = await callMultiplayerBackend<T>(path, {
    method: options.method,
    body: options.body,
    accessToken: session.accessToken,
  });

  if (res.status === 401) {
    // Attempt automatic refresh token rotation
    const refreshRes = await callMultiplayerBackend<{
      accessToken?: string;
      refreshToken?: string;
      user?: { id: string; username: string };
    }>('/api/auth/refresh', {
      method: 'POST',
      body: { refreshToken: session.refreshToken },
    });

    if (refreshRes.ok && refreshRes.data.accessToken && refreshRes.data.refreshToken) {
      const nextSession: BffSessionData = {
        accessToken: refreshRes.data.accessToken,
        refreshToken: refreshRes.data.refreshToken,
        userId: refreshRes.data.user?.id || session.userId,
        username: refreshRes.data.user?.username || session.username,
        updatedAt: Date.now(),
      };
      res = await callMultiplayerBackend<T>(path, {
        method: options.method,
        body: options.body,
        accessToken: nextSession.accessToken,
      });
      return { ...res, refreshedSession: nextSession };
    }

    return {
      ok: false,
      status: 401,
      data: { error: 'Your session has expired. Please sign in again.' } as T,
      clearCookie: true,
    };
  }

  return res;
}

export function buildBffResponse(result: BackendCallResult): NextResponse {
  const res = NextResponse.json(result.data, { status: result.status });
  if (result.refreshedSession) attachSessionCookie(res, result.refreshedSession);
  if (result.clearCookie) clearSessionCookie(res);
  return res;
}

export function rejectCrossOrigin(req: NextRequest): NextResponse | null {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return null;
  const origin = req.headers.get('origin');
  const reqWith = req.headers.get('x-requested-with');
  if (reqWith === 'TrailmatesWeb') return null;
  if (!origin) return null;
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || '';
  try {
    if (new URL(origin).host === host) return null;
  } catch {
    // invalid origin
  }
  return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
}
