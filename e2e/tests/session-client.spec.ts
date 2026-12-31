import { test, expect } from '@playwright/test';
import { checkSessionOrStartGuest } from '@/lib/auth/sessionCheck';
import { authFetch } from '@/lib/api/fetchClient';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useItineraryStore } from '@/lib/stores/useItineraryStore';

const member = { id: 1, nickname: '여행자', email: 'test@example.invalid', profileImage: null, provider: null };
const originalFetch = globalThis.fetch;
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
let alerts: string[];
let navigation: string[];

test.beforeEach(() => {
  alerts = [];
  navigation = [];
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      alert: (message: string) => alerts.push(message),
      location: { replace: (url: string) => navigation.push(url), reload: () => navigation.push('reload') },
    },
  });
  useAuthStore.setState({ user: member, isAuthenticated: true });
});

test.afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow);
  else Reflect.deleteProperty(globalThis, 'window');
  useAuthStore.setState(useAuthStore.getInitialState(), true);
  useItineraryStore.setState(useItineraryStore.getInitialState(), true);
});

test('프로필 저장 후 세션 조회가 실패해도 확인된 회원 상태를 지우지 않는다', async () => {
  for (const status of [429, 503, 403, 0]) {
    globalThis.fetch = async () => {
      if (!status) throw new TypeError('offline');
      return new Response(null, { status });
    };
    await useAuthStore.getState().fetchSession();
    expect(useAuthStore.getState()).toMatchObject({ user: member, isAuthenticated: true });
  }
  globalThis.fetch = async () => Response.json({ data: { isAuthenticated: false, user: null, expired: 'member' } });
  await useAuthStore.getState().fetchSession();
  expect(useAuthStore.getState()).toMatchObject({ user: null, isAuthenticated: false });
});

test('목록 조회 401 이후 로그아웃 통신이 끊겨도 로딩이 끝나고 목록을 다시 요청할 수 있다', async () => {
  const calls: string[] = [];
  globalThis.fetch = async url => {
    calls.push(String(url));
    if (url === '/api/auth/logout') throw new TypeError('offline');
    return new Response(null, { status: 401 });
  };
  await useItineraryStore.getState().loadItineraries();
  expect(calls).toEqual(['/api/proxy/itineraries?page=0&size=20', '/api/auth/logout']);
  expect(alerts).toHaveLength(1);
  expect(navigation).toEqual([]);
  expect(useAuthStore.getState()).toMatchObject({ user: member, isAuthenticated: true });
  expect(useItineraryStore.getState()).toMatchObject({ isLoading: false, listStatus: 'error' });

  globalThis.fetch = async () => Response.json({
    success: true, data: { content: [], totalElements: 0, totalPages: 0, number: 0, size: 20 },
  });
  await useItineraryStore.getState().loadItineraries();
  expect(useItineraryStore.getState()).toMatchObject({ isLoading: false, listStatus: 'success' });
});

test('401 처리 후 원래 응답을 반환하고 로그아웃 확인 결과에 맞게 이동한다', async () => {
  for (const status of [200, 503]) {
    useAuthStore.setState({ user: member, isAuthenticated: true });
    const denied = new Response(null, { status: 401 });
    globalThis.fetch = async url => url === '/api/auth/logout'
      ? Response.json({ data: { success: status === 200, localCleared: true } }, { status })
      : denied;
    expect(await authFetch('/api/itineraries')).toBe(denied);
    expect(useAuthStore.getState()).toMatchObject({ user: null, isAuthenticated: false });
  }
  expect(navigation).toEqual(['/login', '/login?error=logout_unconfirmed']);
  expect(alerts).toEqual([]);
});

test('비회원 401에서는 로그아웃 없이 새로고침을 요청하고 원래 요청을 마친다', async () => {
  useAuthStore.setState({ user: { ...member, guest: true } });
  const calls: string[] = [];
  globalThis.fetch = async url => {
    calls.push(String(url));
    return new Response(null, { status: 401 });
  };
  expect((await authFetch('/api/itineraries')).status).toBe(401);
  expect(calls).toEqual(['/api/proxy/itineraries']);
  expect(navigation).toEqual(['reload']);
});

test('세션 확인 실패 시 비회원 발급과 자동 재요청을 하지 않고 수동 재시도로 복구한다', async () => {
  for (const response of [
    new Response(null, { status: 429 }), new Response(null, { status: 503 }),
    new Response(null, { status: 403 }), Response.json({ data: {} }),
  ]) {
    const calls: string[] = [];
    globalThis.fetch = async url => {
      calls.push(String(url));
      return response;
    };
    expect(await checkSessionOrStartGuest()).toEqual({
      phase: response.status === 429 ? 'rateLimited' : 'unavailable',
    });
    expect(calls).toEqual(['/api/auth/session']);
  }
  globalThis.fetch = async () => Response.json({ data: { isAuthenticated: true, user: member } });
  expect(await checkSessionOrStartGuest()).toEqual({ phase: 'ready', user: member });
});

test('회원 만료는 비회원 발급 없이 로그인 대상으로 남긴다', async () => {
  const calls: string[] = [];
  globalThis.fetch = async url => {
    calls.push(String(url));
    return Response.json({ data: { isAuthenticated: false, user: null, expired: 'member' } });
  };
  expect(await checkSessionOrStartGuest()).toEqual({ phase: 'ready', user: null, expired: 'member' });
  expect(calls).toEqual(['/api/auth/session']);
});

test('중복 진입 시 비회원 발급 한도와 발급 후 세션 조회 제한을 구분한다', async () => {
  for (const blockedAt of ['guest', 'session']) {
    const calls: string[] = [];
    globalThis.fetch = async url => {
      calls.push(String(url));
      if (calls.length === 1) return Response.json({ data: { isAuthenticated: false, user: null, expired: null } });
      if (url === '/api/auth/guest' && blockedAt === 'session') return Response.json({ data: { guest: true } });
      return Response.json({ error: '발급 한도' }, { status: 429 });
    };
    const [first, second] = await Promise.all([checkSessionOrStartGuest(), checkSessionOrStartGuest()]);
    expect(second).toEqual(first);
    if (blockedAt === 'guest') {
      expect(first).toEqual({ phase: 'guestBlocked', message: '발급 한도' });
      expect(calls).toEqual(['/api/auth/session', '/api/auth/guest']);
    } else {
      expect(first).toEqual({ phase: 'rateLimited' });
      expect(calls).toEqual(['/api/auth/session', '/api/auth/guest', '/api/auth/session']);
    }
  }
});

test('같은 화면의 동시 401은 로그아웃 실패와 경고를 한 번만 처리하고 모든 호출을 끝낸다', async () => {
  let attempts = 0;
  let finished = 0;
  globalThis.fetch = async url => {
    if (url === '/api/auth/logout') {
      attempts++;
      throw new DOMException('timeout', 'TimeoutError');
    }
    return new Response(null, { status: 401 });
  };
  const responses = await Promise.all(['/api/itineraries', '/api/trip-chats/current', '/api/places'].map(
    url => authFetch(url).finally(() => { finished++; }),
  ));
  expect(responses.map(r => r.status)).toEqual([401, 401, 401]);
  expect(finished).toBe(3);
  expect(attempts).toBe(1);
  expect(alerts).toHaveLength(1);
  expect(navigation).toEqual([]);
  await authFetch('/api/itineraries');
  expect(attempts).toBe(2);
});

test('로그아웃 전에 시작한 프로필 조회는 늦게 도착해도 회원을 복원하지 않는다', async () => {
  let finish!: (response: Response) => void;
  globalThis.fetch = async url => {
    if (url === '/api/auth/session') return new Promise<Response>(resolve => { finish = resolve; });
    return url === '/api/auth/logout' ? Response.json({ data: { success: true, localCleared: true } })
      : new Response(null, { status: 401 });
  };
  const stale = useAuthStore.getState().fetchSession();
  await authFetch('/api/itineraries');
  finish(Response.json({ data: { isAuthenticated: true, user: member } }));
  await stale;
  expect(useAuthStore.getState()).toMatchObject({ user: null, isAuthenticated: false });
});

test('다른 계정으로 바뀐 뒤 도착한 이전 API의 401은 새 계정을 로그아웃하지 않는다', async () => {
  let count = 0;
  globalThis.fetch = async () => {
    count++;
    useAuthStore.setState({ user: { ...member, id: 2 } });
    return new Response(null, { status: 401 });
  };
  await authFetch('/api/itineraries');
  expect(count).toBe(1);
  expect(alerts).toEqual([]);
  expect(navigation).toEqual([]);
});

test('빈 사용자와 불완전한 인증 응답은 보호 화면을 열지 않는다', async () => {
  for (const user of [{}, { id: -1 }, { id: '1' }, { id: 1, guest: 'true' }]) {
    globalThis.fetch = async () => Response.json({ data: { isAuthenticated: true, user } });
    expect(await checkSessionOrStartGuest()).toEqual({ phase: 'unavailable' });
  }
});

test('인증 서버 오류 및 잘못된 JSON은 회원 정보를 유지한다', async () => {
  for (const status of [500, 502, 503, 504, 200]) {
    globalThis.fetch = async () => new Response('{', { status });
    await useAuthStore.getState().fetchSession();
    expect(useAuthStore.getState()).toMatchObject({ user: member, isAuthenticated: true });
  }
});
