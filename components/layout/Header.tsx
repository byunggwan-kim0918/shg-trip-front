'use client';

import type { RefObject } from 'react';
import Link from 'next/link';
import { CircleUserRound, Compass, Luggage } from 'lucide-react';
import GuestLoginLink from '@/components/auth/GuestLoginLink';
import Logo from '@/components/common/Logo';
import PublicHeader from '@/components/common/PublicHeader';
import ThemeToggle from '@/components/common/ThemeToggle';
import { ROUTES } from '@/lib/routes';
import { useAuthStore } from '@/lib/stores';
import { useItineraryStore } from '@/lib/stores/useItineraryStore';
import AvatarMenu from './AvatarMenu';

export default function Header({ detail, checking, trigger, open, onOpen }: {
  detail: boolean;
  checking: boolean;
  trigger: RefObject<HTMLButtonElement | null>;
  open: boolean;
  onOpen: () => void;
}) {
  const saving = useItineraryStore(s => s.isEditingSteps || s.isSelectingAlternative);
  const guest = useAuthStore(s => s.user?.guest === true);
  const menu = (
    <nav aria-label="여행 메뉴" className="flex shrink-0 items-center gap-1 sm:gap-3">
      {!detail && (
        <Link href="/trips" title="여행 코스" className="inline-flex min-h-11 min-w-11 items-center justify-center text-sm font-medium hover:text-accent sm:px-3">
          <Compass size={19} aria-hidden className="sm:hidden" />
          <span className="max-sm:sr-only">여행 코스</span>
        </Link>
      )}
      <button
        ref={trigger}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? 'app-sidebar' : undefined}
        onClick={onOpen}
        className="flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-semibold hover:bg-accent-soft hover:text-accent sm:px-3"
      >
        <Luggage size={18} aria-hidden />내 여행
      </button>
      <ThemeToggle />
      {(detail || !guest) && (guest ? (
        <GuestLoginLink
          label={<><CircleUserRound size={19} strokeWidth={1.7} aria-hidden />로그인</>}
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-[10px] px-2 text-[13px] font-semibold text-text-2 hover:bg-surface-hover max-[360px]:px-1 max-[360px]:[&>svg]:hidden"
        />
      ) : <AvatarMenu header />)}
    </nav>
  );

  if (!detail) return <PublicHeader className="shrink-0">{menu}</PublicHeader>;

  return (
    <header inert={saving} aria-busy={saving} className="relative z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-header-border bg-header-bg px-[clamp(12px,3vw,24px)]">
      <Link href={ROUTES.trips} prefetch={false} aria-label="SHG trip 홈으로 이동"
        className="inline-flex min-h-11 min-w-11 items-center gap-2 text-[15px] font-extrabold tracking-[-0.02em] hover:opacity-80 max-[380px]:gap-1 max-[380px]:text-sm">
        <Logo />
        <span className="whitespace-nowrap max-[310px]:sr-only">SHG trip</span>
      </Link>
      {!checking && menu}
    </header>
  );
}
