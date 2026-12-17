import { useContext, type ReactNode } from 'react';
import Link from 'next/link';
import { ChevronDown, Luggage } from 'lucide-react';
import Logo from '@/components/common/Logo';
import { TripListContext } from '@/components/layout/TripListContext';
import { ROUTES } from '@/lib/routes';
import styles from './workspace.module.css';

export function TripHomeLink({ mobile = false, busy = false }: { mobile?: boolean; busy?: boolean }) {
  const placement = mobile
    ? 'inline-flex gap-2 pr-1 pl-2 text-sm font-semibold whitespace-nowrap lg:hidden'
    : 'hidden w-11 lg:inline-flex';
  return (
    <Link href={ROUTES.trips} prefetch={false} aria-label={mobile ? '내 여행 홈으로 이동' : 'SHG trip 홈으로 이동'}
      title="내 여행 홈" inert={busy}
      className={`-ml-2 h-11 shrink-0 items-center justify-center rounded-[10px] hover:bg-surface-hover active:bg-surface-3 ${placement}`}>
      <Logo size={mobile ? 24 : 26} />
      {mobile && '내 여행'}
    </Link>
  );
}

export function TripSwitcher({ children, busy = false, onDetails }: {
  children?: ReactNode;
  busy?: boolean;
  onDetails?: () => void;
}) {
  const list = useContext(TripListContext);
  if (!list) return null;
  const { trigger, open, show } = list;
  return (
    <div className={styles.switcher} inert={busy} aria-busy={busy}>
      <TripHomeLink mobile />
      <button type="button" ref={trigger} data-trip-switcher=""
        aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? 'app-sidebar' : undefined}
        onClick={() => show(onDetails)}
        className="inline-flex items-center justify-center gap-1.5 rounded-[9px] text-sm font-semibold whitespace-nowrap text-text-2 hover:bg-surface-hover hover:text-accent">
        <span className="hidden items-center gap-1.5 lg:inline-flex"><Luggage size={16} aria-hidden />내 여행</span>
        <span className="contents lg:hidden">
          {children ? <>{children}<span className="sr-only">여행 전환</span></> : <>여행 전환 <ChevronDown size={15} aria-hidden /></>}
        </span>
      </button>
    </div>
  );
}
