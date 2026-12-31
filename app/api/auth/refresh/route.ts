import { NextRequest, NextResponse } from 'next/server';
import { clearSessionCookies, readSession } from '@/lib/server/session';
import { tryRefresh } from '@/lib/server/backendFetch';
import { isSameOrigin } from '@/lib/server/requestGuards';

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const session = readSession(request.cookies);
  const refreshed = session ? await tryRefresh(request, session.guest) : { status: 401 };
  if ('status' in refreshed) {
    const response = NextResponse.json({ error: 'Refresh failed' }, { status: refreshed.status });
    if (refreshed.status === 401) clearSessionCookies(response.headers);
    return response;
  }

  const response = NextResponse.json({ data: { success: true } });
  for (const cookie of refreshed.cookies) response.headers.append('Set-Cookie', cookie);
  return response;
}
