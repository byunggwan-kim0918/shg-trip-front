'use client';

import Link from 'next/link';
import { PanelLeftOpen } from 'lucide-react';
import { useAppStore, useAuthStore } from '@/lib/stores';
import GuestLoginLink from '@/components/auth/GuestLoginLink';
import Logo from '@/components/common/Logo';
import { ROUTES } from '@/lib/routes';

/** 사이드바가 서랍으로 접히는 모바일 전용 막대. 넓은 화면의 메뉴는 모두 사이드바에 있다. */
export default function Header() {
  const isGuest = useAuthStore((s) => s.user?.guest === true);
  const sidebarOpen = useAppStore((s) => s.sidebarOpen);
  const setSidebarOpen = useAppStore((s) => s.setSidebarOpen);

  return (
    <header className="flex h-14 shrink-0 items-center gap-1 border-b border-header-border bg-header-bg px-3 md:hidden" role="banner">
      {!sidebarOpen && (
        <>
          <button
            id="header-sidebar-open"
            type="button"
            aria-controls="app-sidebar"
            aria-expanded={sidebarOpen}
            onClick={(event) => {
              setSidebarOpen(true);
              if (event.detail === 0) requestAnimationFrame(() => document.getElementById('sidebar-fold')?.focus());
            }}
            className="flex h-11 w-11 items-center justify-center rounded-[10px] text-muted transition-colors hover:bg-surface-hover"
            aria-label="사이드바 열기"
          >
            <PanelLeftOpen size={17} aria-hidden="true" />
          </button>
          <Link
            href={ROUTES.trips}
            aria-label="홈으로 이동"
            className="flex items-center gap-2 transition-opacity hover:opacity-80"
          >
            <Logo size={26} />
            <span className="text-[15px] font-bold text-foreground">SHG trip</span>
          </Link>
        </>
      )}
      {isGuest && (
        <GuestLoginLink className="ml-auto rounded-[10px] border border-card-border px-3.5 py-2 text-[13px] font-bold text-foreground transition-colors hover:bg-surface-hover" />
      )}
    </header>
  );
}
