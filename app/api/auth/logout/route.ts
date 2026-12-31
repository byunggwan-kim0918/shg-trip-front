import { NextRequest, NextResponse } from 'next/server';
import { clearSessionCookies, readSession, refreshCookie } from '@/lib/server/session';
import { BACKEND_URL } from '@/lib/server/backendFetch';
import { clientIpHeader, isSameOrigin } from '@/lib/server/requestGuards';

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  let confirmed = false;
  try {
    const access = readSession(request.cookies)?.accessToken;
    const res = await fetch(`${BACKEND_URL}/api/auth/logout`, {
      method: 'POST',
      headers: {
        ...clientIpHeader(request),
        Cookie: refreshCookie(request),
        ...(access ? { Authorization: `Bearer ${access}` } : {}),
      },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    confirmed = res.ok && (await res.json()).success === true;
  } catch {
    // 원격 폐기 여부와 무관하게 공용 기기에 로그인 쿠키를 남기지 않는다.
  }
  const response = NextResponse.json(
    { data: { success: confirmed, localCleared: true } },
    { status: confirmed ? 200 : 503, headers: { 'Cache-Control': 'no-store' } },
  );
  clearSessionCookies(response.headers);
  return response;
}
