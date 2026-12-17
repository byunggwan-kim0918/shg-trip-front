'use client';

import { createContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Luggage } from 'lucide-react';
import Header from './Header';
import TripDrawer from './TripDrawer';
import { TripListContext } from './TripListContext';
import { ROUTES } from '@/lib/routes';

export const TripReadyContext = createContext<((id: number) => void) | null>(null);

export default function TripLayout({ children, detail = false }: {
  children: ReactNode;
  detail?: boolean;
}) {
  const [drawer, setDrawer] = useState<{ onDetails?: () => void } | null>(null);
  const open = drawer !== null;
  const [ready, setReady] = useState<number | null>(null);
  const router = useRouter();
  const trigger = useRef<HTMLButtonElement>(null);
  // 목록을 읽는 중에는 이동을 보류한다. 다른 여행을 고른 경우 그 선택이 우선이다.
  useEffect(() => {
    if (ready !== null && !open) router.replace(ROUTES.trip(ready));
  }, [ready, open, router]);

  function show(onDetails?: () => void) {
    setDrawer({ onDetails });
  }

  function close(navigating = false, afterClose?: () => void) {
    if (navigating) setReady(null);
    setDrawer(null);
    // 본문의 inert가 풀린 뒤에 초점을 돌려야 상세 창을 닫을 때도 여행지명으로 돌아온다.
    requestAnimationFrame(() => {
      trigger.current?.focus({ preventScroll: true });
      afterClose?.();
    });
  }

  return (
    <div className="bg-surface">
      <div inert={open} className="isolate flex h-dvh flex-col overflow-hidden">
        {!detail && (
          <Header>
            <button type="button" ref={trigger} data-trip-switcher=""
              aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? 'app-sidebar' : undefined}
              onClick={() => show()}
              className="flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-semibold hover:bg-accent-soft hover:text-accent sm:px-3">
              <Luggage size={18} aria-hidden />내 여행
            </button>
          </Header>
        )}
        <main aria-label="메인 콘텐츠" className={detail
          ? 'shg-trip-main min-h-0 flex-1 overflow-y-auto bg-card-bg'
          : 'min-h-0 flex-1 overflow-y-auto px-[5vw]'}>
          {detail
            ? <TripListContext.Provider value={{ trigger, open, show }}>{children}</TripListContext.Provider>
            : <TripReadyContext.Provider value={setReady}>{children}</TripReadyContext.Provider>}
        </main>
      </div>
      {drawer && (
        <TripDrawer detail={detail} onDismiss={close} readyTrip={ready}
          onDetails={drawer.onDetails ? () => close(false, drawer.onDetails) : undefined} />
      )}
    </div>
  );
}
