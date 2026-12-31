import type { NextRequest } from 'next/server';
import { readSession, issuedCookies, refreshCookie } from './session';
import { clientIpHeader } from './requestGuards';

export const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:8080';

export async function backendFetch(
  path: string,
  options: RequestInit = {},
): Promise<Response> {
  return fetch(`${BACKEND_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
}

/** cookies는 BFF가 브라우저로 넘겨야 할 Set-Cookie 목록이다. */
export interface AuthFetchResult {
  response: Response;
  cookies: string[];
}

/**
 * 401이면 refresh_token 쿠키로 1회 갱신 후 재시도하고, 새 __session + refresh_token Set-Cookie를 cookies에 담는다.
 */
export async function authBackendFetch(
  path: string,
  options: RequestInit = {},
  request: NextRequest,
): Promise<AuthFetchResult> {
  const session = readSession(request.cookies);
  const accessToken = session?.accessToken;
  const outCookies: string[] = [];
  const forwarded = clientIpHeader(request);

  if (!accessToken) {
    return {
      response: new Response(JSON.stringify({ error: 'No session' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
      cookies: outCookies,
    };
  }

  const res = await backendFetch(path, {
    ...options,
    headers: {
      ...options.headers,
      ...forwarded,
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status !== 401) {
    return { response: res, cookies: outCookies };
  }

  const refreshResult = await tryRefresh(request, session?.guest === true);
  if ('status' in refreshResult) {
    const response = refreshResult.status === 401 ? res : new Response(null, { status: refreshResult.status });
    return { response, cookies: outCookies };
  }

  outCookies.push(...refreshResult.cookies);

  // 갱신에 성공한 뒤의 통신 장애는 만료가 아니다. 이미 회전한 쿠키를 잃지 않는다.
  const retryRes = await backendFetch(path, {
    ...options,
    headers: {
      ...options.headers,
      ...forwarded,
      Authorization: `Bearer ${refreshResult.accessToken}`,
    },
  }).catch(() => new Response(null, { status: 503 }));

  return { response: retryRes, cookies: outCookies };
}

/** 인증 만료와 갱신 서비스의 일시 장애를 구분한다. */
export async function tryRefresh(
  request: Request,
  guest: boolean,
): Promise<{ accessToken: string; cookies: string[] } | { status: 401 | 429 | 503 }> {
  const cookie = refreshCookie(request);
  if (!cookie) return { status: 401 };
  try {
    const res = await fetch(`${BACKEND_URL}/api/auth/refresh`, {
      method: 'POST',
      headers: { ...clientIpHeader(request), Cookie: cookie },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 429) return { status: 429 };
    if (!res.ok) return { status: res.status === 401 ? 401 : 503 };
    const accessToken: string = (await res.json()).data.accessToken;
    if (typeof accessToken !== 'string' || !accessToken.trim()) return { status: 503 };
    return { accessToken, cookies: issuedCookies(res, accessToken, guest) };
  } catch {
    return { status: 503 };
  }
}
