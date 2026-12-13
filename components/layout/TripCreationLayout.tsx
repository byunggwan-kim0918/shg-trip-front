'use client';

import { createContext, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Luggage } from 'lucide-react';
import Logo from '@/components/common/Logo';
import ThemeToggle from '@/components/common/ThemeToggle';
import Sidebar from './Sidebar';
import { ROUTES } from '@/lib/routes';

export const TripReadyContext = createContext<((id: number) => void) | null>(null);

export default function TripCreationLayout({ children }: { children: ReactNode }) {
  // 새 여행에서 목록을 열어도 지도 화면의 사이드바 너비와 접힘 상태는 바뀌지 않는다.
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState<number | null>(null);
  const router = useRouter();
  const trigger = useRef<HTMLButtonElement>(null);
  // 목록을 읽는 중에는 이동을 보류한다. 다른 여행을 고른 경우 그 선택이 우선이다.
  useEffect(() => {
    if (ready !== null && !open) router.replace(ROUTES.trip(ready));
  }, [ready, open, router]);

  const close = (navigating = false) => {
    if (navigating) setReady(null);
    setOpen(false);
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
  };

  return (
    <div className="bg-surface">
      <div inert={open} className="flex h-dvh flex-col overflow-hidden">
        <header className="flex h-16 shrink-0 items-center justify-between pl-[5vw] pr-[calc(5vw-10px)] sm:h-20">
          <Link href="/" className="flex min-h-11 items-center gap-2 text-lg font-extrabold tracking-[-0.035em] sm:gap-2.5 sm:text-xl">
            <Logo size={32} />SHG trip
          </Link>
          <nav aria-label="여행 메뉴" className="flex items-center gap-1 sm:gap-3">
            <Link href="/trips" className="hidden min-h-11 items-center px-3 text-[15px] font-medium hover:text-accent sm:flex">여행 코스</Link>
            <button
              ref={trigger}
              type="button"
              aria-haspopup="dialog"
              aria-expanded={open}
              aria-controls={open ? 'app-sidebar' : undefined}
              onClick={() => setOpen(true)}
              className="flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-semibold hover:bg-accent-soft hover:text-accent sm:px-3 sm:text-[15px]"
            >
              <Luggage size={18} aria-hidden="true" />내 여행
            </button>
            <ThemeToggle />
          </nav>
        </header>
        <main aria-label="메인 콘텐츠" className="min-h-0 flex-1 overflow-y-auto px-[5vw]">
          <TripReadyContext.Provider value={setReady}>{children}</TripReadyContext.Provider>
        </main>
      </div>
      {open && <Sidebar onDismiss={close} readyTrip={ready} />}
    </div>
  );
}
