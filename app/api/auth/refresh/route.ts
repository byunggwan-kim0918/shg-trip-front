import { NextRequest, NextResponse } from 'next/server';
import { deleteSessionCookie, getSession, sessionCookies } from '@/lib/server/session';
import { BACKEND_URL } from '@/lib/server/backendFetch';
import { clientIpHeader } from '@/lib/server/requestGuards';

export async function POST(request: NextRequest) {
  const incomingCookie = request.headers.get('cookie') ?? '';

  const springRes = await fetch(`${BACKEND_URL}/api/auth/refresh`, {
    method: 'POST',
    headers: {
      ...clientIpHeader(request),
      Cookie: incomingCookie,
    },
  });

  if (!springRes.ok) {
    const response = NextResponse.json(
      { error: 'Refresh failed' },
      { status: 401 },
    );
    response.headers.append('Set-Cookie', deleteSessionCookie());
    return response;
  }

  const springData = await springRes.json();
  const newAccessToken: string = springData.data.accessToken;

  const response = NextResponse.json({ data: { success: true } });

  const guest = (await getSession())?.guest === true;
  for (const cookie of sessionCookies(newAccessToken, guest)) response.headers.append('Set-Cookie', cookie);

  const setCookieHeaders = springRes.headers.getSetCookie?.() ?? [];
  for (const setCookie of setCookieHeaders) {
    response.headers.append('Set-Cookie', setCookie);
  }

  return response;
}
