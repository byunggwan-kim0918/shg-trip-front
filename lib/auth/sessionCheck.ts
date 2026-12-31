import type { UserInfo } from '@/lib/stores/useAuthStore';

type SessionCheck =
  | { phase: 'ready'; user: UserInfo | null; expired?: 'member' | 'guest' | null }
  | { phase: 'rateLimited' | 'unavailable' };

export function isSessionUser(user: unknown): user is UserInfo {
  if (!user || typeof user !== 'object' || Array.isArray(user)) return false;
  const { id, guest, nickname } = user as Partial<UserInfo>;
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0 &&
    (guest === undefined || typeof guest === 'boolean') &&
    (nickname == null || typeof nickname === 'string');
}

/** 세션 API는 만료도 200으로 응답한다. 조회 실패만으로 기존 회원 상태를 지우지 않는다. */
export async function checkSession(): Promise<SessionCheck> {
  try {
    const res = await fetch('/api/auth/session', { credentials: 'include', signal: AbortSignal.timeout(30000) });
    if (res.status === 429) return { phase: 'rateLimited' };
    if (!res.ok) return { phase: 'unavailable' };

    const { data } = await res.json();
    if (data?.isAuthenticated === true && isSessionUser(data.user)) {
      return { phase: 'ready', user: data.user };
    }
    if (data?.isAuthenticated === false && data.user === null &&
        (data.expired === null || data.expired === 'member' || data.expired === 'guest')) {
      return { phase: 'ready', user: null, expired: data.expired };
    }
  } catch {
    // 통신 중단과 응답 파싱 오류는 모두 재시도할 수 있다.
  }
  return { phase: 'unavailable' };
}

type EntryCheck = SessionCheck | { phase: 'guestBlocked'; message: string | null };

async function verifyEntry(): Promise<EntryCheck> {
  const session = await checkSession();
  // 회원 세션이 만료된 경우 비회원으로 시작하면 기존 일정이 사라진 것처럼 보인다.
  if (session.phase !== 'ready' || session.user || session.expired === 'member') return session;

  const res = await fetch('/api/auth/guest', { method: 'POST', credentials: 'include', signal: AbortSignal.timeout(10000) });
  if (res.ok) return checkSession();
  if (res.status !== 429) return { phase: 'unavailable' };
  const body = await res.json().catch(() => null);
  return { phase: 'guestBlocked', message: typeof body?.error === 'string' ? body.error : null };
}

// StrictMode에서 확인 요청만 공유하면 비회원 발급이 두 번 실행된다.
let pendingEntry: Promise<EntryCheck> | null = null;

export function checkSessionOrStartGuest(): Promise<EntryCheck> {
  pendingEntry ??= verifyEntry().finally(() => {
    pendingEntry = null;
  });
  return pendingEntry;
}
