'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ChevronDown, CircleUserRound, Compass, MapPin, Plus } from 'lucide-react';
import GuestLoginLink from '@/components/auth/GuestLoginLink';
import Logo from '@/components/common/Logo';
import ThemeToggle from '@/components/common/ThemeToggle';
import AvatarMenu from '@/components/layout/AvatarMenu';
import { TripGroups, TripNavMore, type SidebarTrip } from '@/components/layout/TripGroups';
import { ROUTES } from '@/lib/routes';
import { useAuthStore } from '@/lib/stores';
import styles from './itineraryList.module.css';

function DestinationMenu({ trips }: { trips: SidebarTrip[] }) {
  const [open, setOpen] = useState(false);
  const [destination, setDestination] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const nav = useRef<HTMLElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [open]);

  return (
    <div ref={box} onKeyDown={event => {
      if (open && event.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
      <button type="button" className={styles.browse} ref={trigger} aria-expanded={open}
        aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
        <MapPin size={16} strokeWidth={1.7} aria-hidden />여행지별 보기<ChevronDown size={14} aria-hidden />
      </button>
      {open && (
        <nav id={id} aria-label="여행지별 일정" ref={nav} tabIndex={-1} className={styles.destinations}>
          <Link href="/trips" className="mb-1 flex min-h-11 items-center gap-2 border-b border-card-border px-3 text-sm hover:text-accent">
            <Compass size={16} aria-hidden />여행 코스 둘러보기
          </Link>
          <TripGroups trips={trips} expandedDestination={destination} onToggle={setDestination}
            onNavigate={() => setOpen(false)} variant="menu" />
          <TripNavMore navRef={nav} />
        </nav>
      )}
    </div>
  );
}

export default function DashboardHeader({ trips, search, children, loading }: {
  trips?: SidebarTrip[];
  search?: ReactNode;
  children?: ReactNode;
  loading?: boolean;
}) {
  const guest = useAuthStore(state => state.user?.guest === true);
  return (
    <header className={styles.toolbar}>
      <Link href={ROUTES.trips} className={styles.brand} aria-label="SHG trip 홈으로 이동">
        <Logo size={28} /> SHG trip
      </Link>
      {search}
      {!loading && (
        <div className={styles.actions}>
          {trips ? <DestinationMenu trips={trips} /> : (
            <Link className={styles.browse} href={ROUTES.newTrip}>
              <Plus size={16} aria-hidden />새 여행
            </Link>
          )}
          <ThemeToggle />
          {guest ? (
            <GuestLoginLink className={styles.login}
              label={<><CircleUserRound size={19} strokeWidth={1.7} aria-hidden /><span>로그인</span></>} />
          ) : <AvatarMenu header />}
        </div>
      )}
      {children}
    </header>
  );
}
