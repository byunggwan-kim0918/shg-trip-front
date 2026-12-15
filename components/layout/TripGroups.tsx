import { useMemo, type MouseEvent, type RefObject } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight } from 'lucide-react';
import { ROUTES } from '@/lib/routes';
import { useItineraryStore } from '@/lib/stores/useItineraryStore';
import type { ItineraryStatus, ItinerarySummary } from '@/lib/types/itinerary';
import { normalizeText } from '@/lib/utils/text';
import { dateRange } from '@/lib/utils/tripStatus';
import DestinationThumbnail from '@/components/common/DestinationThumbnail';

const STATUS_LABELS: Record<ItineraryStatus, string> = {
  DRAFT: '계획 중',
  FINALIZED: '확정됨',
  ARCHIVED: '보관됨',
};

export type SidebarTrip = Pick<ItinerarySummary, 'id' | 'title' | 'destination' | 'status' | 'startDate' | 'endDate' | 'tags'>;

export function destinationName(trip: SidebarTrip) {
  return normalizeText(trip.destination) || '여행지 미정';
}

function tripTitle(trip: SidebarTrip) {
  return normalizeText(trip.title) || destinationName(trip);
}

export function TripLink({ trip, active, showDestination, onNavigate }: {
  trip: SidebarTrip;
  active: boolean;
  showDestination?: boolean;
  onNavigate: () => void;
}) {
  return (
    <li>
      <Link
        href={ROUTES.trip(trip.id)}
        prefetch={false}
        aria-current={active ? 'page' : undefined}
        data-sidebar-item=""
        onNavigate={event => {
          if (active) event.preventDefault();
          onNavigate();
        }}
        className="relative flex min-h-[50px] flex-col justify-center gap-0.5 rounded-lg px-2.5 py-1.5 pl-3.5 text-foreground hover:bg-surface-hover aria-[current=page]:bg-accent-soft aria-[current=page]:before:absolute aria-[current=page]:before:inset-y-2.5 aria-[current=page]:before:left-1 aria-[current=page]:before:w-0.5 aria-[current=page]:before:rounded-full aria-[current=page]:before:bg-accent"
      >
        <span title={tripTitle(trip)} className="line-clamp-2 break-words text-balance text-[13px] leading-snug font-semibold">
          {tripTitle(trip)}
        </span>
        <span className="text-xs leading-snug text-muted tabular-nums">
          {showDestination && <>{destinationName(trip)} · </>}
          {dateRange(trip.startDate, trip.endDate)}{STATUS_LABELS[trip.status] && <> · {STATUS_LABELS[trip.status]}</>}
        </span>
      </Link>
    </li>
  );
}

export function TripGroups({ trips, activeTrip, expandedDestination, onToggle, onNavigate, variant }: {
  trips: SidebarTrip[];
  activeTrip?: SidebarTrip;
  expandedDestination: string | null;
  onToggle: (name: string | null) => void;
  onNavigate: () => void;
  variant: 'menu' | 'compact' | 'drawer';
}) {
  const activeDestination = activeTrip ? destinationName(activeTrip) : null;
  const groups = useMemo(() => {
    const grouped = new Map<string, SidebarTrip[]>();
    for (const trip of trips) {
      const name = destinationName(trip);
      const group = grouped.get(name);
      if (group) group.push(trip);
      else grouped.set(name, [trip]);
    }
    return [...grouped.entries()];
  }, [trips]);
  return (
    <ul className={variant === 'menu' ? 'space-y-1' : 'space-y-1.5 pt-2'}>
      {groups.map(([name, items]) => {
        const expanded = name === expandedDestination;
        const groupId = `sidebar-destination-${items[0].id}`;
        return (
          <li key={name}>
            <button
              type="button"
              aria-expanded={expanded}
              data-sidebar-item=""
              aria-controls={groupId}
              onClick={() => onToggle(expanded ? null : name)}
              className="flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-left text-sm font-semibold text-foreground hover:bg-surface-hover pointer-coarse:min-h-11"
            >
              {variant === 'compact' && (
                <span className="size-[38px] shrink-0 overflow-hidden rounded-[9px]">
                  <DestinationThumbnail city={name} />
                </span>
              )}
              <span className="min-w-0 flex-1 break-words">
                {name}
                {!expanded && name === activeDestination && (
                  <>
                    <span className="ml-1.5 inline-block size-1.5 rounded-full bg-accent align-middle" aria-hidden="true" />
                    <span className="sr-only"> 현재 여행이 있는 여행지</span>
                  </>
                )}
              </span>
              {variant === 'menu' && items.length > 1 && <span aria-hidden="true" className="text-xs font-normal tabular-nums text-muted">{items.length}</span>}
              <ChevronRight size={15} aria-hidden="true" className={`shrink-0 text-muted ${expanded ? 'rotate-90' : ''}`} />
            </button>
            <ul id={groupId} aria-label={`${name} 일정`} hidden={!expanded} className="pb-1.5">
              {items.map((trip) => (
                <TripLink key={trip.id} trip={trip} active={trip.id === activeTrip?.id} onNavigate={onNavigate} />
              ))}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}

export function TripNavMore({ navRef }: { navRef: RefObject<HTMLElement | null> }) {
  const pathname = usePathname();
  const { itineraryPagination, isLoading, isDeleting, loadOlderItineraries } = useItineraryStore();
  const loadingMore = itineraryPagination.status === 'loading';
  const moreError = itineraryPagination.status === 'error';
  if (itineraryPagination.nextPage === null) return null;

  async function handleLoadMore(event: MouseEvent<HTMLButtonElement>) {
    if (isLoading || isDeleting || loadingMore) return;
    const button = event.currentTarget;
    const nav = navRef.current;
    const listItems = () => Array.from(nav?.querySelectorAll<HTMLElement>('[data-sidebar-item]') ?? [])
      .filter((item) => item.getClientRects().length > 0);
    const previous = event.detail === 0 ? new Set(listItems()) : null;
    await loadOlderItineraries();
    if (!previous) return;
    requestAnimationFrame(() => {
      if (window.location.pathname !== pathname || !nav?.getClientRects().length) return;
      if (document.activeElement !== button && (button.isConnected || document.activeElement !== document.body)) return;
      const next = listItems().find((item) => !previous.has(item));
      if (next) next.focus();
      else if (!button.isConnected) nav.focus({ preventScroll: true });
    });
  }

  return (
    <div className="mt-2 border-t border-sidebar-border pt-1">
      {moreError && <p role="status" className="px-1 pt-2 text-xs text-muted">이전 여행을 불러오지 못했어요.</p>}
      <button
        type="button"
        aria-disabled={isLoading || isDeleting || loadingMore}
        onClick={(event) => void handleLoadMore(event)}
        className="min-h-11 w-full rounded-lg px-2 text-left text-[13px] font-semibold text-muted hover:bg-surface-hover aria-disabled:opacity-60"
      >
        {loadingMore ? '여행을 불러오는 중…' : moreError ? '다시 시도' : '여행 더 보기'}
      </button>
    </div>
  );
}
