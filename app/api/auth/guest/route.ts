import { NextRequest, NextResponse } from 'next/server';
import { getSession, sessionCookies } from '@/lib/server/session';
import { BACKEND_URL } from '@/lib/server/backendFetch';
import { clientIpHeader, isSameOrigin } from '@/lib/server/requestGuards';

/**
 * 로그인 없이 쓰는 비회원 세션을 만든다. 세션이 이미 있으면(회원·비회원) 새로 만들지 않는다.
 * 백엔드가 같은 IP의 발급 수를 시간당으로 막고 429를 돌려주면 그대로 전달한다.
 */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  const existing = await getSession();
  if (existing) {
    return NextResponse.json({ data: { guest: existing.guest } });
  }

  let springRes: Response;
  try {
    springRes = await fetch(`${BACKEND_URL}/api/auth/guest`, {
      method: 'POST',
      headers: clientIpHeader(request),
    });
  } catch {
    return NextResponse.json({ error: 'Unable to reach authentication server' }, { status: 502 });
  }

  if (!springRes.ok) {
    const error = (await springRes.json().catch(() => null))?.error;
    const response = NextResponse.json(
      { error: error?.message ?? '잠시 후 다시 시도해 주세요.', code: error?.code ?? null },
      { status: springRes.status },
    );
    const retryAfter = springRes.headers.get('retry-after');
    if (retryAfter) response.headers.set('Retry-After', retryAfter);
    return response;
  }

  const { data } = await springRes.json();
  const response = NextResponse.json({ data: { guest: true } });
  for (const cookie of sessionCookies(data.accessToken, true)) response.headers.append('Set-Cookie', cookie);
  for (const cookie of springRes.headers.getSetCookie?.() ?? []) response.headers.append('Set-Cookie', cookie);
  return response;
}
