import { test, expect } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { NextRequest } from 'next/server';
import { POST as logout } from '@/app/api/auth/logout/route';
import { POST as refresh } from '@/app/api/auth/refresh/route';
import { POST as startOAuth } from '@/app/api/auth/oauth-state/route';
import { POST as callback } from '@/app/api/auth/callback/route';
import { GET as check } from '@/app/api/auth/session/route';
import { issuedCookies } from '@/lib/server/session';
import { middleware } from '@/middleware';
import { POST as proxy } from '@/app/api/proxy/[...path]/route';

const originalFetch = globalThis.fetch;
const originalSecret = process.env.SESSION_SECRET;
test.beforeEach(() => {
  process.env.SESSION_SECRET = randomBytes(32).toString('hex');
  globalThis.fetch = async () => { throw new Error('unexpected call'); };
});
test.afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalSecret === undefined) delete process.env.SESSION_SECRET;
  else process.env.SESSION_SECRET = originalSecret;
});

function upstream(lifetime = 120) {
  return Response.json({ data: { accessToken: 'updated' } }, {
    headers: { 'Set-Cookie': `refresh_token=next; Path=/; Max-Age=${lifetime}; HttpOnly; SameSite=Lax` },
  });
}

function request(path: string, origin = 'same-origin') {
  const session = issuedCookies(upstream(), 'test-access', false)[0].split(';')[0];
  return new NextRequest(`https://example.test/api/auth/${path}`, {
    method: path === 'session' ? 'GET' : 'POST',
    headers: { 'Sec-Fetch-Site': origin, Cookie: `${session}; refresh_token=test; unrelated=private` },
  });
}

test('쿠키 수명은 회원·비회원의 정책과 서버가 허용한 잔여 기간을 모두 지킨다', () => {
  expect(issuedCookies(upstream(45), 'test', false)[0]).toContain('Max-Age=45');
  expect(issuedCookies(upstream(2592000), 'test', false)[0]).toContain('Max-Age=604800');
  expect(issuedCookies(upstream(2592000), 'test', true)[0]).toContain('Max-Age=2592000');
  expect(() => issuedCookies(upstream(0), 'test', false)).toThrow();
});

test('다른 출처 요청은 쿠키를 변경하거나 서버를 호출하지 않는다', async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return upstream(); };
  for (const route of [logout, refresh, startOAuth, callback, check]) {
    const res = await route(request(route === check ? 'session' : 'action', 'cross-site'));
    expect(res.status).toBe(403);
    expect(res.headers.getSetCookie()).toEqual([]);
  }
  expect(calls).toBe(0);
  const landing = middleware(new NextRequest('https://example.test/login?force=true'));
  expect(landing.headers.getSetCookie()).toEqual([]);
});

test('로그아웃은 서버의 성공 응답을 확인하고 필요한 인증 정보만 보낸다', async () => {
  let forwarded: Headers | undefined;
  globalThis.fetch = async (_, init) => {
    forwarded = new Headers(init?.headers);
    return Response.json({ success: true });
  };
  const res = await logout(request('logout'));
  expect(res.status).toBe(200);
  expect((await res.json()).data.success).toBe(true);
  expect(forwarded?.get('cookie')).toBe('refresh_token=test');
  expect(forwarded?.get('authorization')).toBe('Bearer test-access');
  expect(res.headers.getSetCookie().filter(c => c.includes('Max-Age=0'))).toHaveLength(3);
});

test('서버 장애와 실패 응답은 원격 로그아웃 성공으로 표시하지 않고 기기 쿠키는 지운다', async () => {
  for (const result of [null, Response.json({ success: false }), new Response(null, { status: 500 })]) {
    globalThis.fetch = async () => {
      if (result === null) throw new Error('offline');
      return result;
    };
    const res = await logout(request('logout'));
    expect(res.status).toBe(503);
    expect((await res.json()).data).toEqual({ success: false, localCleared: true });
    expect(res.headers.getSetCookie().filter(c => c.includes('Max-Age=0'))).toHaveLength(3);
  }
});

test('갱신 실패 중 일시 장애는 쿠키를 보존하고 인증 만료만 삭제한다', async () => {
  for (const status of [503, 429, 401]) {
    globalThis.fetch = async () => new Response(null, { status });
    const res = await refresh(request('refresh'));
    expect(res.status).toBe(status);
    expect(res.headers.getSetCookie()).toHaveLength(status === 401 ? 3 : 0);
  }
});

test('현재 사용자 조회가 갱신되면 새 토큰으로 한 번만 재조회한다', async () => {
  const calls: string[] = [];
  globalThis.fetch = async (path, init) => {
    calls.push(new URL(String(path)).pathname);
    if (calls.length === 1) return new Response(null, { status: 401 });
    if (calls.length === 2) return upstream(9);
    return Response.json({ data: { id: 1, authenticated: new Headers(init?.headers).get('authorization') === 'Bearer updated' } });
  };
  const res = await check(request('session'));
  expect(calls).toEqual(['/api/users/me', '/api/auth/refresh', '/api/users/me']);
  expect((await res.json()).data.user.authenticated).toBe(true);
  expect(res.headers.getSetCookie()[0]).toContain('Max-Age=9');
});

test('인증 경로는 공통 프록시에서 처리하지 않는다', async () => {
  const res = await proxy(request('guest'), { params: Promise.resolve({ path: ['auth', 'guest'] }) });
  expect(res.status).toBe(404);
  expect(res.headers.getSetCookie()).toEqual([]);
});

test('회원 조회가 제한되면 기존 쿠키를 유지하고 갱신 직후라면 교체 쿠키를 보낸다', async () => {
  for (const stage of ['initial', 'refresh', 'retry']) {
    const calls: string[] = [];
    globalThis.fetch = async url => {
      calls.push(new URL(String(url)).pathname);
      if (stage !== 'initial' && calls.length === 1) return new Response(null, { status: 401 });
      if (stage === 'retry' && calls.length === 2) return upstream(15);
      return new Response(null, { status: 429 });
    };
    const res = await check(request('session'));
    expect(res.status).toBe(429);
    const cookies = res.headers.getSetCookie();
    if (stage === 'retry') {
      expect(calls).toEqual(['/api/users/me', '/api/auth/refresh', '/api/users/me']);
      expect(cookies.find(cookie => cookie.startsWith('__session='))).toContain('Max-Age=15');
      expect(cookies.find(cookie => cookie.startsWith('refresh_token='))).toContain('refresh_token=next');
    } else {
      expect(calls).toEqual(stage === 'initial' ? ['/api/users/me'] : ['/api/users/me', '/api/auth/refresh']);
      expect(cookies).toEqual([]);
    }
  }
});

test('조회 또는 갱신에서 받은 403을 만료로 바꿔 회원 쿠키를 지우지 않는다', async () => {
  for (const sequence of [[403], [401, 403]]) {
    const statuses = [...sequence];
    globalThis.fetch = async () => new Response(null, { status: statuses.shift() });
    const res = await check(request('session'));
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.headers.getSetCookie()).toEqual([]);
    expect(statuses).toEqual([]);
  }
});

test('갱신 후 사용자 응답 파싱이 실패해도 교체한 쿠키를 잃지 않는다', async () => {
  for (const malformed of [new Response('{'), Response.json({ data: {} })]) {
    const queue = [new Response(null, { status: 401 }), upstream(40), malformed];
    globalThis.fetch = async () => queue.shift()!;
    const res = await check(request('session'));
    expect(res.status).toBe(503);
    expect(res.headers.getSetCookie().some(c => c.startsWith('refresh_token=next'))).toBe(true);
  }
});

test('일정 API의 갱신 후 재요청 연결이 끊겨도 교체 쿠키를 보존한다', async () => {
  const calls: string[] = [];
  globalThis.fetch = async url => {
    calls.push(new URL(String(url)).pathname);
    if (calls.length === 1) return new Response(null, { status: 401 });
    if (calls.length === 2) return upstream(55);
    throw new TypeError('offline');
  };
  const res = await proxy(request('session'), { params: Promise.resolve({ path: ['itineraries'] }) });
  expect(res.status).toBe(503);
  expect(calls).toEqual(['/api/itineraries', '/api/auth/refresh', '/api/itineraries']);
  expect(res.headers.getSetCookie().some(c => c.startsWith('refresh_token=next;'))).toBe(true);
});

test('갱신 후 응답 본문 전송이 중단되면 오류와 교체 쿠키를 캐시 없이 전달한다', async () => {
  for (const type of ['application/json', 'application/octet-stream']) {
    const broken = new ReadableStream({
      start(controller) { controller.error(new TypeError('interrupted')); },
    });
    const queue = [new Response(null, { status: 401 }), upstream(55),
      new Response(broken, { headers: { 'Content-Type': type } })];
    globalThis.fetch = async () => queue.shift()!;
    const res = await proxy(request('session'), { params: Promise.resolve({ path: ['itineraries'] }) });
    expect(res.status).toBe(502);
    expect(res.headers.get('cache-control')).toContain('no-store');
    expect(res.headers.getSetCookie().some(c => c.startsWith('refresh_token=next;'))).toBe(true);
    expect(res.headers.getSetCookie().some(c => c.startsWith('__session='))).toBe(true);
    expect(queue).toHaveLength(0);
  }
});
