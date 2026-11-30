import { NextRequest, NextResponse } from 'next/server';
import { getSession, deleteGuestMarkerCookie, deleteSessionCookie, sessionCookies } from '@/lib/server/session';
import { BACKEND_URL } from '@/lib/server/backendFetch';
import { clientIpHeader } from '@/lib/server/requestGuards';

/** expired: 있던 세션이 끝났다. 회원은 로그인 화면으로 보내고, 비회원 세션만 새로 받는다. */
function unauthenticatedBody(expired: 'member' | 'guest' | null) {
  return { data: { isAuthenticated: false, user: null, expired } };
}

/**
 * 미인증 응답은 항상 __session을 지운다. 쿠키가 남으면 미들웨어가 /login을 /app으로
 * 되돌려 AuthGuard와 서로 튕기며 빈 화면에 갇힌다.
 */
function unauthenticated(expired: 'member' | 'guest' | null = null): NextResponse {
  const response = NextResponse.json(unauthenticatedBody(expired));
  response.headers.append('Set-Cookie', deleteSessionCookie());
  response.headers.append('Set-Cookie', deleteGuestMarkerCookie());
  return response;
}

/** 요청 상한(429)·서버 오류는 세션이 끝났다는 뜻이 아니라 쿠키를 지우지 않는다. */
function cannotDecide(status: number): boolean {
  return status >= 500 || status === 429;
}

/** 인증 여부를 판단할 수 없는 상태. 쿠키는 유지하고 AuthGuard가 재시도 화면을 띄운다. */
function unavailable(status = 503): NextResponse {
  return NextResponse.json({ error: 'Session verification failed' }, { status });
}

export async function GET(request: NextRequest) {
  const session = await getSession();
  const accessToken = session?.accessToken;

  if (!accessToken) {
    // 복호화 실패(키 교체·손상)도 여기로 온다
    return unauthenticated();
  }

  let springRes: Response;
  try {
    springRes = await fetch(`${BACKEND_URL}/api/users/me`, {
      headers: { ...clientIpHeader(request), Authorization: `Bearer ${accessToken}` },
    });
  } catch {
    return unavailable();
  }

  if (springRes.ok) {
    const springData = await springRes.json();
    return NextResponse.json({
      data: { isAuthenticated: true, user: springData.data },
    });
  }

  const expired = session.guest ? 'guest' : 'member';
  if (springRes.status !== 401) {
    return cannotDecide(springRes.status) ? unavailable(springRes.status) : unauthenticated(expired);
  }

  const incomingCookie = request.headers.get('cookie') ?? '';
  let refreshRes: Response;
  try {
    refreshRes = await fetch(`${BACKEND_URL}/api/auth/refresh`, {
      method: 'POST',
      headers: { ...clientIpHeader(request), Cookie: incomingCookie },
    });
  } catch {
    return unavailable();
  }

  if (!refreshRes.ok) {
    return cannotDecide(refreshRes.status) ? unavailable(refreshRes.status) : unauthenticated(expired);
  }

  const refreshData = await refreshRes.json();
  const newAccessToken: string = refreshData.data.accessToken;
  // refresh_token은 이미 회전됐으므로 이후 결과와 상관없이 새 쿠키를 브라우저에 넘긴다
  const rotatedCookies = [
    ...sessionCookies(newAccessToken, session.guest),
    ...(refreshRes.headers.getSetCookie?.() ?? []),
  ];
  const withRotatedCookies = (response: NextResponse) => {
    for (const setCookie of rotatedCookies) response.headers.append('Set-Cookie', setCookie);
    return response;
  };

  let retryRes: Response;
  try {
    retryRes = await fetch(`${BACKEND_URL}/api/users/me`, {
      headers: { ...clientIpHeader(request), Authorization: `Bearer ${newAccessToken}` },
    });
  } catch {
    return withRotatedCookies(unavailable());
  }

  if (!retryRes.ok) {
    return cannotDecide(retryRes.status) ? withRotatedCookies(unavailable(retryRes.status)) : unauthenticated(expired);
  }

  const retryData = await retryRes.json();
  return withRotatedCookies(
    NextResponse.json({ data: { isAuthenticated: true, user: retryData.data } }),
  );
}
