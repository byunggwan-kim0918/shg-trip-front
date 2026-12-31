'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { forceLogout } from '@/lib/api/fetchClient';
import { useAuthStore } from '@/lib/stores';
import { checkSessionOrStartGuest } from '@/lib/auth/sessionCheck';
import { RETURN_TO_PARAM, sanitizeReturnTo } from '@/lib/auth/returnTo';

type Phase = 'checking' | 'ready' | 'unavailable' | 'rateLimited' | 'guestBlocked';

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
  const logoutRedirecting = useAuthStore((s) => s.logoutRedirecting);
  const user = useAuthStore((s) => s.user);

  useEffect(() => {
    if (isDemo || phase !== 'checking') return;
    let active = true;
    const before = useAuthStore.getState();
    checkSessionOrStartGuest()
      .then((result) => {
        if (!active) return;
        if (useAuthStore.getState() !== before) {
          setPhase('unavailable');
          return;
        }
        if (result.phase === 'ready') {
          useAuthStore.setState({ user: result.user, isAuthenticated: result.user !== null });
        } else if (result.phase === 'guestBlocked') {
          setGuestMessage(result.message);
        }
        setPhase(result.phase);
      })
      .catch(() => { if (active) setPhase('unavailable'); });
    return () => { active = false; };
  }, [isDemo, phase]);

  useEffect(() => {
    // 명시적 로그아웃은 서버 종료 확인 결과를 담아 직접 이동한다.
    if (phase === 'ready' && !isAuthenticated && !isDemo && !logoutRedirecting) {
      const params = new URLSearchParams();
      const returnTo = sanitizeReturnTo(pathname + window.location.search);
      if (returnTo) params.set(RETURN_TO_PARAM, returnTo);
      router.replace(returnTo ? `/login?${params.toString()}` : '/login');
    }
  }, [phase, isAuthenticated, isDemo, logoutRedirecting, pathname, router]);

  const needsOnboarding = !!user && !user.guest && !user.nickname;

  useEffect(() => {
    if (phase === 'ready' && isAuthenticated && !isDemo && needsOnboarding) {
      router.replace('/onboarding');
    }
  }, [phase, isAuthenticated, isDemo, needsOnboarding, router]);

  if (phase === 'unavailable' || phase === 'rateLimited') {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background p-4">
        <div className="flex w-full max-w-[360px] flex-col items-start rounded-xl border border-card-border bg-card-bg p-6">
          <h1 className="text-[17px] font-bold text-foreground">
            {phase === 'rateLimited' ? '잠시 후 다시 시도해 주세요' : '서버에 연결하지 못했어요'}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted">
            {phase === 'rateLimited'
              ? '요청이 많아 지금은 로그인 상태를 확인할 수 없어요.'
              : '로그인 상태를 확인하는 중 문제가 생겼습니다. 잠시 후 다시 시도해 주세요.'}
          </p>
          <div className="mt-5 flex w-full gap-2">
            <button
              type="button"
              onClick={() => setPhase('checking')}
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-[10px] bg-accent px-4 py-2.5 text-sm font-bold text-accent-fg transition-[filter] hover:brightness-105"
            >
              다시 시도
            </button>
            <button
              type="button"
              onClick={forceLogout}
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-[10px] border border-card-border px-4 py-2.5 text-center text-sm font-semibold text-foreground transition-colors hover:bg-surface-hover"
            >
              다시 로그인
            </button>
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
