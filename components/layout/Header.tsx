'use client';

import Link from 'next/link';
import { Sun, Moon, PanelLeftOpen } from 'lucide-react';
import { useAppStore, useAuthStore } from '@/lib/stores';
import { toggleThemeWithTransition } from '@/lib/theme';
import HeaderSearch from './HeaderSearch';
import AvatarMenu from './AvatarMenu';
import GuestLoginLink from '@/components/auth/GuestLoginLink';
import Logo from '@/components/common/Logo';
import { ROUTES } from '@/lib/routes';

export default function Header({ itineraryDetail = false }: { itineraryDetail?: boolean }) {
  const isGuest = useAuthStore((s) => s.user?.guest === true);
  const sidebarOpen = useAppStore((s) => s.sidebarOpen);
  const setSidebarOpen = useAppStore((s) => s.setSidebarOpen);
  const theme = useAppStore((s) => s.theme);

  // 드로어가 열린 채 아바타·검색을 누르면 첫 클릭이 backdrop(z-30)에 먹히므로 그보다 위에 둔다.
  return (
    <header
      className={`sticky top-0 z-[35] flex h-[60px] shrink-0 items-center gap-2.5 border-b border-header-border bg-header-bg backdrop-blur-xl sm:gap-4 ${itineraryDetail ? 'px-3 sm:px-5 lg:hidden' : 'px-5'}`}
      role="banner"
    >
      <div className="flex items-center gap-3">
        {!sidebarOpen && (
          <>
            <Link
              href={ROUTES.trips}
              aria-label="홈으로 이동"
              className="flex items-center gap-2 transition-opacity hover:opacity-80 md:hidden"
            >
              <Logo size={26} />
              <span className="text-[15px] font-bold text-foreground">SHG trip</span>
            </Link>
            <button
              id="header-sidebar-open"
              type="button"
              aria-controls="app-sidebar"
              aria-expanded={sidebarOpen}
              onClick={(event) => {
                setSidebarOpen(true);
                if (event.detail === 0) requestAnimationFrame(() => document.getElementById('sidebar-fold')?.focus());
              }}
              className="flex h-11 w-11 items-center justify-center rounded-[10px] text-muted transition-colors hover:bg-surface-hover md:hidden"
              aria-label="사이드바 열기"
            >
              <PanelLeftOpen size={17} aria-hidden="true" />
            </button>
          </>
        )}
      </div>

      <HeaderSearch />

      {/* 모바일에서 아이콘들을 오른쪽으로 미는 ml-auto는 HeaderSearch가 갖는다. */}
      <div className="flex items-center gap-2.5 sm:ml-auto">
        {(!itineraryDetail || isGuest) && <button
          type="button"
          onClick={toggleThemeWithTransition}
          className="flex h-11 w-11 items-center justify-center rounded-[10px] text-muted hover:bg-surface-hover transition-colors"
          aria-label={theme === 'light' ? '다크 모드로 전환' : '라이트 모드로 전환'}
        >
          {theme === 'light' ? <Moon size={17} aria-hidden="true" /> : <Sun size={17} aria-hidden="true" />}
        </button>}
        {isGuest ? (
          <GuestLoginLink className="rounded-[10px] border border-card-border px-3.5 py-2 text-[13px] font-bold text-foreground transition-colors hover:bg-surface-hover" />
        ) : (
          <AvatarMenu showTheme={itineraryDetail} />
        )}
      </div>
    </header>
  );
}
