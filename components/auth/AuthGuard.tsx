'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore, type UserInfo } from '@/lib/stores';
import { RETURN_TO_PARAM, sanitizeReturnTo } from '@/lib/auth/returnTo';

type Phase = 'checking' | 'ready' | 'unavailable' | 'guestBlocked';

interface SessionCheck {
  status: number;
  body: { data?: { isAuthenticated?: boolean; user?: UserInfo | null; expired?: 'member' | 'guest' | null } } | null;
}

// 동시에 두 번 확인하면(StrictMode 이중 effect 등) 만료 토큰으로 refresh가 두 번 나가고,
// 백엔드는 회전된 refresh_token 재사용을 탈취로 보고 세션을 전부 끊는다.
let pendingCheck: Promise<SessionCheck> | null = null;

interface GuestStart {
  ok: boolean;
  status: number;
  message: string | null;
}

/** 세션이 없으면 비회원 세션을 받는다. 같은 IP 발급 한도(429)면 로그인 안내를 띄운다. */
async function startGuestSession(): Promise<GuestStart> {
  const res = await fetch('/api/auth/guest', { method: 'POST', credentials: 'include' });
  if (res.ok) return { ok: true, status: res.status, message: null };
  const body = await res.json().catch(() => null);
  return { ok: false, status: res.status, message: body?.error ?? null };
}

function checkSession(): Promise<SessionCheck> {
  pendingCheck ??= fetch('/api/auth/session', { credentials: 'include' })
    .then(async (res) => ({ status: res.status, body: res.ok ? await res.json() : null }))
    .finally(() => {
      pendingCheck = null;
    });
  return pendingCheck;
}

interface AuthGuardProps {
  children: React.ReactNode;
  /** 세션을 확인하는 동안 개인 데이터 조회 없이 보여 줄 화면. */
  fallback?: React.ReactNode;
}

export default function AuthGuard({ children, fallback = null }: AuthGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const isDemo = process.env.NEXT_PUBLIC_DEMO_MODE === 'true';
  const [phase, setPhase] = useState<Phase>(isDemo ? 'ready' : 'checking');
  const [guestMessage, setGuestMessage] = useState<string | null>(null);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);

  // 스토어의 fetchSession은 5xx와 미인증을 구분하지 못한다. 5xx에 /login으로 보내면
  // 미들웨어가 쿠키를 보고 /app으로 되돌려 무한히 튕기므로 여기서 직접 판정한다.
  const applyCheck = useCallback(({ status, body }: SessionCheck) => {
    if (status >= 500) {
      setPhase('unavailable');
      return;
    }
    useAuthStore.setState({
      user: body?.data?.user ?? null,
      isAuthenticated: body?.data?.isAuthenticated === true,
    });
    setPhase('ready');
  }, []);

  const verify = useCallback(() => {
    checkSession()
      .then(async (check) => {
        // 끝난 회원 세션을 비회원으로 바꾸면 회원 일정 대신 빈 목록을 보게 되어 로그인 화면으로 보낸다.
        const memberExpired = check.body?.data?.expired === 'member';
        if (check.status < 500 && check.body?.data?.isAuthenticated !== true && !memberExpired) {
          const guest = await startGuestSession();
          if (!guest.ok) {
            if (guest.status >= 500) {
              setPhase('unavailable');
            } else {
              setGuestMessage(guest.message);
              setPhase('guestBlocked');
            }
            return;
          }
          return applyCheck(await checkSession());
        }
        applyCheck(check);
      })
      .catch(() => setPhase('unavailable'));
  }, [applyCheck]);

  useEffect(() => {
    if (!isDemo) verify();
  }, [verify, isDemo]);

  useEffect(() => {
    if (phase === 'ready' && !isAuthenticated && !isDemo) {
      // force=true는 미들웨어가 남은 쿠키를 지운 뒤 /login으로 보낸다(서로 튕기는 경로 차단)
      const params = new URLSearchParams({ force: 'true' });
      const returnTo = sanitizeReturnTo(pathname + window.location.search);
      if (returnTo) params.set(RETURN_TO_PARAM, returnTo);
      router.replace(`/login?${params.toString()}`);
    }
  }, [phase, isAuthenticated, isDemo, pathname, router]);

  const needsOnboarding = !!user && !user.guest && !user.nickname;

  useEffect(() => {
    if (phase === 'ready' && isAuthenticated && !isDemo && needsOnboarding) {
      router.replace('/onboarding');
    }
  }, [phase, isAuthenticated, isDemo, needsOnboarding, router]);

  if (phase === 'unavailable') {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background p-4">
        <div className="flex w-full max-w-[360px] flex-col items-start rounded-xl border border-card-border bg-card-bg p-6">
          <h1 className="text-[17px] font-bold text-foreground">서버에 연결하지 못했어요</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">
            로그인 상태를 확인하는 중 문제가 생겼습니다. 잠시 후 다시 시도해 주세요.
          </p>
          <div className="mt-5 flex w-full gap-2">
            <button
              type="button"
              onClick={() => {
                setPhase('checking');
                verify();
              }}
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-[10px] bg-accent px-4 py-2.5 text-sm font-bold text-accent-fg transition-[filter] hover:brightness-105"
            >
              다시 시도
            </button>
            <a
              href="/login?force=true"
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-[10px] border border-card-border px-4 py-2.5 text-center text-sm font-semibold text-foreground transition-colors hover:bg-surface-hover"
            >
              다시 로그인
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'guestBlocked') {
    const returnTo = sanitizeReturnTo(pathname + (typeof window === 'undefined' ? '' : window.location.search));
    const loginHref = returnTo ? `/login?${new URLSearchParams({ [RETURN_TO_PARAM]: returnTo })}` : '/login';
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background p-4">
        <div className="flex w-full max-w-[360px] flex-col items-start rounded-xl border border-card-border bg-card-bg p-6">
          <h1 className="text-[17px] font-bold text-foreground">지금은 로그인 없이 시작할 수 없어요</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">
            {guestMessage ?? '잠시 후 다시 시도하거나 로그인해 주세요.'}
          </p>
          <a
            href={loginHref}
            className="mt-5 inline-flex min-h-11 w-full items-center justify-center rounded-[10px] bg-accent px-4 py-2.5 text-center text-sm font-bold text-accent-fg transition-[filter] hover:brightness-105"
          >
            로그인하고 계속하기
          </a>
        </div>
      </div>
    );
  }

  if (phase !== 'ready' || (!isAuthenticated && !isDemo)) return <>{fallback}</>;
  if (!isDemo && needsOnboarding) return <>{fallback}</>;

  return <>{children}</>;
}
