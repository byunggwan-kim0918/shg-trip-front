import { NextRequest, NextResponse } from 'next/server';
import { readSession, clearSessionCookies } from '@/lib/server/session';
import { BACKEND_URL, tryRefresh } from '@/lib/server/backendFetch';
import { clientIpHeader, isSameOrigin } from '@/lib/server/requestGuards';
import { isSessionUser } from '@/lib/auth/sessionCheck';

function unauthenticated(expired: 'member' | 'guest' | null, clear = true): NextResponse {
  const response = NextResponse.json({ data: { isAuthenticated: false, user: null, expired } });
  if (clear) clearSessionCookies(response.headers);
  return response;
}

function unavailable(status = 503): NextResponse {
  return NextResponse.json({ error: 'Session verification failed' }, { status });
}

async function profile(request: NextRequest, token: string): Promise<NextResponse | null> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/users/me`, {
      headers: { ...clientIpHeader(request), Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
      redirect: 'error',
    });
    if (res.status === 401) return null;
    if (!res.ok) return unavailable(res.status >= 500 || res.status === 429 ? res.status : 503);
    const user = (await res.json()).data;
    if (!isSessionUser(user)) return unavailable();
    return NextResponse.json({ data: { isAuthenticated: true, user } });
  } catch {
    return unavailable();
  }
}

export async function GET(request: NextRequest) {
  if ((request.headers.has('sec-fetch-site') || request.headers.has('origin')) && !isSameOrigin(request)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  const session = readSession(request.cookies);
  if (!session) {
    // 처음 열었던 탭의 늦은 응답으로 다른 탭이 방금 받은 쿠키를 지우지 않는다.
    return unauthenticated(null, ['__session', '__guest', 'refresh_token'].some(k => request.cookies.has(k)));
  }

  const current = await profile(request, session.accessToken);
  if (current) return current;
  const expired = session.guest ? 'guest' : 'member';
  const refreshed = await tryRefresh(request, session.guest);
  if ('status' in refreshed) {
    return refreshed.status === 401 ? unauthenticated(expired) : unavailable(refreshed.status);
  }
  const retry = await profile(request, refreshed.accessToken);
  if (!retry) return unauthenticated(expired);
  // 갱신은 이미 끝났으므로 사용자 조회가 잠시 실패해도 교체된 토큰을 전달한다.
  for (const cookie of refreshed.cookies) retry.headers.append('Set-Cookie', cookie);
  return retry;
}
