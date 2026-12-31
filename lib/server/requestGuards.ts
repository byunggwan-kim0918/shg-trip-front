import type { NextRequest } from 'next/server';

/**
 * 브라우저 IP. 공개 ALB가 X-Forwarded-For 끝에 붙인 값만 믿는다(앞쪽 값은 브라우저가 지어낼 수 있다).
 * 백엔드는 BFF만 부를 수 있어 이 값을 X-Client-Ip로 넘기면 IP별 한도에 쓴다.
 */
export function clientIp(request: Request): string | null {
  return clientIpFrom(request.headers);
}

/** 서버 컴포넌트는 Request 대신 next/headers의 헤더만 받는다. */
export function clientIpFrom(headers: Pick<Headers, 'get'>): string | null {
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    const parts = forwarded.split(',').map((p) => p.trim()).filter(Boolean);
    const last = parts[parts.length - 1];
    if (last) return last;
  }
  return headers.get('x-real-ip');
}

export function clientIpHeader(request: Request): Record<string, string> {
  return clientIpHeaderFrom(request.headers);
}

export function clientIpHeaderFrom(headers: Pick<Headers, 'get'>): Record<string, string> {
  const ip = clientIpFrom(headers);
  return ip ? { 'X-Client-Ip': ip } : {};
}

/**
 * 상태를 바꾸는 요청은 같은 사이트 화면에서 온 것만 받는다. 세션 쿠키가 SameSite=Lax라 다른 사이트의 POST에는
 * 쿠키가 붙지 않지만, 쿠키 없이도 비회원 세션을 새로 받을 수 있어 Origin을 함께 본다.
 */
export function isSameOrigin(request: NextRequest): boolean {
  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite) return fetchSite === 'same-origin';
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    const expected = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;
    return new URL(origin).origin === new URL(expected).origin;
  } catch {
    return false;
  }
}
