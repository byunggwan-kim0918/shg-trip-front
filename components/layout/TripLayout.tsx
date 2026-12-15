'use client';

import { createContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Header from './Header';
import TripDrawer from './TripDrawer';
import { ROUTES } from '@/lib/routes';

export const TripReadyContext = createContext<((id: number) => void) | null>(null);

export default function TripLayout({ children, detail = false, checking = false }: {
  children: ReactNode;
  detail?: boolean;
  checking?: boolean;
}) {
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
      <div inert={open} className="isolate flex h-dvh flex-col overflow-hidden">
        <Header detail={detail} checking={checking} trigger={trigger} open={open} onOpen={() => setOpen(true)} />
        <main aria-label="메인 콘텐츠" className={detail
          ? 'shg-trip-main min-h-0 flex-1 overflow-y-auto bg-card-bg'
          : 'min-h-0 flex-1 overflow-y-auto px-[5vw]'}>
          {detail ? children : <TripReadyContext.Provider value={setReady}>{children}</TripReadyContext.Provider>}
        </main>
      </div>
      {open && <TripDrawer detail={detail} onDismiss={close} readyTrip={ready} />}
    </div>
  );
}
