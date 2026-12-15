'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, List, MapPin, Plus, Search, X, CircleUserRound } from 'lucide-react';
import GuestLoginLink from '@/components/auth/GuestLoginLink';
import Logo from '@/components/common/Logo';
import ThemeToggle from '@/components/common/ThemeToggle';
import { ROUTES } from '@/lib/routes';
import { useAppStore, useAuthStore } from '@/lib/stores';
import { useItineraryStore } from '@/lib/stores/useItineraryStore';
import type { ItineraryStatus, ItinerarySummary } from '@/lib/types/itinerary';
import { normalizeText } from '@/lib/utils/text';
import { matchesTripQuery, toSearchTerm } from '@/lib/utils/tripSearch';
import { dateRange } from '@/lib/utils/tripStatus';
import DestinationThumbnail from '@/components/common/DestinationThumbnail';
import AvatarMenu from './AvatarMenu';

const STATUS_LABELS: Record<ItineraryStatus, string> = {
  DRAFT: '계획 중',
  FINALIZED: '확정됨',
  ARCHIVED: '보관됨',
};

type SidebarTrip = Pick<ItinerarySummary, 'id' | 'title' | 'destination' | 'status' | 'startDate' | 'endDate' | 'tags'>;

function destinationName(trip: SidebarTrip) {
  return normalizeText(trip.destination) || '여행지 미정';
}

function tripTitle(trip: SidebarTrip) {
  return normalizeText(trip.title) || destinationName(trip);
}

const MOBILE_QUERY = '(width < 48rem)';

function isMobile() {
  return window.matchMedia(MOBILE_QUERY).matches;
}

function isComposing(event: KeyboardEvent) {
  return event.isComposing || event.keyCode === 229;
}

function TripLink({ trip, active, showDestination, onNavigate }: {
  trip: SidebarTrip;
  active: boolean;
  showDestination?: boolean;
  onNavigate: () => void;
}) {
  return (
    <li>
      <Link
        href={ROUTES.trip(trip.id)}
        aria-current={active ? 'page' : undefined}
        data-sidebar-item=""
        onNavigate={onNavigate}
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

export default function Sidebar({ compact = false, onDismiss, readyTrip }: {
  compact?: boolean;
  onDismiss?: (navigating?: boolean) => void;
  readyTrip?: number | null;
}) {
  const isGuest = useAuthStore((s) => s.user?.guest === true);
  const storedOpen = useAppStore((s) => s.sidebarOpen);
  const desktopOpen = useRef(storedOpen);
  const drawer = !!onDismiss;
  const sidebarOpen = drawer || storedOpen;
  const panel = useRef<HTMLElement>(null);
  const setSidebarOpen = useAppStore((s) => s.setSidebarOpen);
  const { itineraries, currentItinerary, itineraryPagination, listStatus, isLoading, isDeleting,
    loadItineraries, loadOlderItineraries } = useItineraryStore();
  const router = useRouter();
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  const [search, setSearch] = useState({ pathname, query: '' });
  const [groupSelection, setGroupSelection] = useState<{ pathname: string; name: string | null } | null>(null);

  useEffect(() => {
    void loadItineraries();
  }, [loadItineraries]);

  useLayoutEffect(() => {
    if (drawer) {
      panel.current?.querySelector('button')?.focus({ preventScroll: true });
      return;
    }
    // 넓은 창에 펼쳐 둔 목록이 휴대폰 너비에서 일정 전체를 가리지 않게 한다.
    const mobile = window.matchMedia(MOBILE_QUERY);
    if (mobile.matches) setSidebarOpen(false);
    const onChange = () => {
      if (mobile.matches) desktopOpen.current = useAppStore.getState().sidebarOpen;
      setSidebarOpen(mobile.matches ? false : desktopOpen.current);
    };
    mobile.addEventListener('change', onChange);
    return () => mobile.removeEventListener('change', onChange);
  }, [drawer, setSidebarOpen]);

  const trips = useMemo(() => {
    const items: SidebarTrip[] = [...itineraries, ...itineraryPagination.older];
    if (currentItinerary && pathname === ROUTES.trip(currentItinerary.id) &&
        !items.some((item) => item.id === currentItinerary.id)) {
      items.push(currentItinerary);
    }
    return items;
  }, [itineraries, itineraryPagination.older, currentItinerary, pathname]);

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
  const activeTrip = trips.find((trip) => pathname === ROUTES.trip(trip.id));
  const activeDestination = activeTrip ? destinationName(activeTrip) : null;
  const expandedDestination = groupSelection?.pathname === pathname
    ? groupSelection.name
    : (activeDestination ?? (pathname === ROUTES.trips ? groups[0]?.[0] : null));
  const query = search.pathname === pathname ? search.query : '';
  const searchTerm = toSearchTerm(query);
  const hasMore = itineraryPagination.nextPage !== null;
  const loadingMore = itineraryPagination.status === 'loading';
  const moreError = itineraryPagination.status === 'error';
  const results = searchTerm ? trips.filter((trip) => matchesTripQuery(trip, searchTerm)) : [];
  // 목록 화면은 본문에 검색칸이 있다.
  const onTripList = pathname === ROUTES.trips;
  const showNewTrip = !onTripList || listStatus === 'error' || (listStatus === 'success' && !itineraries.length);

  useEffect(() => {
    if (!sidebarOpen || !activeDestination) return;
    const nav = navRef.current;
    const link = nav?.querySelector('[aria-current="page"]');
    if (!nav || !link) return;
    const row = link.getBoundingClientRect();
    const list = nav.getBoundingClientRect();
    if (row.top < list.top) nav.scrollTop += row.top - list.top;
    else if (row.bottom > list.bottom) nav.scrollTop += row.bottom - list.bottom;
  }, [activeDestination, listStatus, pathname, sidebarOpen]);

  function dismissPanel() {
    if (onDismiss) return onDismiss();
    setSidebarOpen(false);
    requestAnimationFrame(() => document.getElementById('header-sidebar-open')?.focus());
  }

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

  function onSidebarNavigate() {
    setGroupSelection(null);
    setSearch({ pathname, query: '' });
    if (onDismiss) onDismiss(true);
    else if (isMobile()) setSidebarOpen(false);
  }

  return (
    <>
      {sidebarOpen && (
        <div
          className={`fixed inset-0 z-30 bg-black/40 ${drawer ? 'shg-backdrop-in' : 'md:hidden'}`}
          onClick={dismissPanel}
          aria-hidden="true"
        />
      )}

      <aside
        ref={panel}
        id="app-sidebar"
        role={drawer ? 'dialog' : undefined}
        aria-modal={drawer || undefined}
        aria-label={drawer ? '내 여행' : '사이드바'}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || isComposing(event.nativeEvent) || (!drawer && !isMobile())) return;
          // 계정 메뉴와 그 창을 닫는 Escape가 서랍까지 닫으면 포커스를 잃는다.
          if (!event.currentTarget.contains(event.target as Node)
            || event.currentTarget.querySelector('[data-account-menu][aria-expanded="true"]')) return;
          dismissPanel();
        }}
        className={drawer
          ? 'trip-drawer fixed inset-y-0 right-0 z-40 flex w-[min(360px,92vw)] flex-col bg-surface px-2 pt-2 pb-[max(.5rem,env(safe-area-inset-bottom))] shadow-2xl'
          : `fixed top-0 left-0 z-40 flex h-full shrink-0 flex-col border-r border-sidebar-border bg-sidebar-bg motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-in-out md:relative md:z-30 ${sidebarOpen
          ? `w-[264px] translate-x-0 ${compact ? 'md:w-52' : onTripList ? 'md:w-[clamp(208px,17vw,240px)] md:bg-surface-2' : ''}`
          : 'invisible w-[264px] -translate-x-full md:visible md:w-14 md:translate-x-0'}`}
      >
        <div className="relative flex h-14 shrink-0 items-center px-1.5">
          <Link
            href={ROUTES.trips}
            aria-label="SHG trip 홈으로 이동"
            onNavigate={() => {
              onSidebarNavigate();
              if (!drawer && !isMobile()) setSidebarOpen(true);
            }}
            className="flex h-11 items-center gap-2 rounded-lg px-2 hover:bg-surface-hover"
          >
            <Logo size={28} />
            {sidebarOpen && <span className="text-[15px] font-extrabold tracking-[-0.02em] text-foreground">SHG trip</span>}
          </Link>
          <button
            id="sidebar-fold"
            type="button"
            aria-controls="app-sidebar-content"
            aria-expanded={sidebarOpen}
            aria-label={drawer ? '내 여행 닫기' : sidebarOpen ? '사이드바 접기' : '사이드바 열기'}
            title={drawer ? '내 여행 닫기' : sidebarOpen ? '사이드바 접기' : '여행함 열기'}
            onClick={() => {
              if (drawer || (sidebarOpen && isMobile())) dismissPanel();
              else setSidebarOpen(!sidebarOpen);
            }}
            className={`absolute grid size-11 place-content-center justify-items-center rounded-lg hover:bg-surface-hover ${sidebarOpen
              ? 'right-1.5 top-1.5 text-muted'
              : 'left-1.5 top-[58px] gap-0.5 bg-accent-soft text-[11px] font-semibold text-accent-weak-fg hover:bg-surface-3'}`}
          >
            {drawer ? <X size={20} aria-hidden="true" /> : sidebarOpen ? <ChevronLeft size={17} aria-hidden="true" /> : (
              <>
                <List size={16} aria-hidden="true" />
                <span>여행함</span>
              </>
            )}
          </button>
        </div>

        <div id="app-sidebar-content" hidden={!sidebarOpen} className={sidebarOpen ? 'flex min-h-0 flex-1 flex-col' : undefined}>
          <div className="shrink-0 px-4 pb-2">
            {drawer && <Link href="/trips" onNavigate={onSidebarNavigate} className="mb-3 flex min-h-11 items-center justify-between text-sm font-semibold sm:hidden">
              여행 코스 <ChevronRight size={16} aria-hidden="true" />
            </Link>}
            <div className="flex min-h-11 items-center justify-between gap-2">
              <h2 className={onTripList && !drawer
                ? 'text-sm font-semibold text-muted' : 'text-[23px] leading-tight font-bold tracking-[-0.035em] text-foreground'}>
                {onTripList && !drawer ? '여행지' : '내 여행'}
              </h2>
              {(drawer || showNewTrip) && <Link
                href={drawer ? ROUTES.trips : ROUTES.newTrip}
                onNavigate={onSidebarNavigate}
                className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-1 text-[13px] font-semibold text-accent-weak-fg hover:bg-surface-hover"
              >
                {drawer ? <>전체 보기 <ChevronRight size={15} aria-hidden="true" /></> : <><Plus size={15} aria-hidden="true" /> 새 여행</>}
              </Link>}
            </div>

            {readyTrip != null && (
              <div role="status">
                <Link href={ROUTES.trip(readyTrip)} replace onNavigate={onSidebarNavigate}
                  className="mb-2 flex min-h-11 items-center justify-between rounded-lg bg-accent-soft px-3 text-sm font-semibold text-accent-weak-fg">
                  완성된 일정 보기 <ChevronRight size={16} aria-hidden />
                </Link>
              </div>
            )}
            {!onTripList && <form
              role="search"
              aria-label="내 여행 검색"
              onSubmit={(event) => {
                event.preventDefault();
                if (listStatus !== 'success' || !results[0]) return;
                onSidebarNavigate();
                router.push(ROUTES.trip(results[0].id));
              }}
              className="mt-1.5 flex min-h-10 items-center gap-2 rounded-[10px] border border-sidebar-border bg-field px-2.5 text-muted focus-within:border-accent pointer-coarse:min-h-11"
            >
              <Search size={15} className="shrink-0" aria-hidden="true" />
              <input
                type="search"
                aria-label="여행지 또는 일정 이름"
                placeholder="여행지 또는 일정 이름"
                value={query}
                onChange={(event) => setSearch({ pathname, query: event.target.value })}
                onKeyDown={(event) => {
                  if (isComposing(event.nativeEvent)) {
                    if (event.key === 'Enter' || event.code === 'Enter' || event.code === 'NumpadEnter') {
                      event.preventDefault();
                    }
                    return;
                  }
                  if (event.key !== 'Escape' || !query) return;
                  event.preventDefault();
                  event.stopPropagation();
                  setSearch({ pathname, query: '' });
                }}
                className="min-w-0 flex-1 bg-transparent py-1 text-base text-foreground placeholder:text-muted-2 outline-none md:text-[13px]"
              />
            </form>}
          </div>

          <nav ref={navRef} tabIndex={-1} aria-label="내 여행" className="min-h-0 flex-1 overflow-y-auto px-4 pb-3 [scrollbar-color:var(--sidebar-border)_transparent] [scrollbar-width:thin]">
            {listStatus === 'error' ? (
              <p className="px-1 py-2 text-xs leading-relaxed text-muted">
                목록을 불러오지 못했어요.{' '}
                <button
                  type="button"
                  onClick={() => void loadItineraries()}
                  className="font-semibold text-foreground underline underline-offset-4 pointer-coarse:min-h-11"
                >
                  다시 시도
                </button>
              </p>
            ) : listStatus !== 'success' ? (
              <div className="shg-wait space-y-1 px-1.5" aria-busy="true" aria-label="여행 목록을 불러오는 중">
                {[72, 48, 60].map(width => (
                  <div key={width} className="flex min-h-10 items-center gap-2" aria-hidden>
                    {compact && <div className="size-[38px] rounded-[9px] bg-surface-3" />}
                    <div className="h-3 rounded bg-skeleton" style={{ width }} />
                  </div>
                ))}
              </div>
            ) : trips.length === 0 ? (
              <div className="flex flex-col items-center gap-2.5 px-4 py-6 text-center">
                <span className="grid size-10 place-items-center rounded-lg bg-surface-3 text-muted-2">
                  <MapPin size={18} aria-hidden="true" />
                </span>
                <span className="text-xs leading-relaxed text-muted-2">아직 저장한 여행이 없어요.</span>
              </div>
            ) : searchTerm ? (
              results.length > 0 ? (
                <ul aria-label="여행 검색 결과">
                  {results.map((trip) => (
                    <TripLink key={trip.id} trip={trip} active={trip.id === activeTrip?.id} showDestination onNavigate={onSidebarNavigate} />
                  ))}
                </ul>
              ) : (
                <p role="status" className="px-1 py-3 text-[13px] text-muted">
                  {hasMore ? '불러온 목록에 일치하는 여행이 없어요.' : '일치하는 여행이 없어요.'}
                </p>
              )
            ) : (
              <ul className={drawer || compact ? 'space-y-1.5 pt-2' : onTripList ? 'space-y-1' : 'divide-y divide-sidebar-border'}>
                {groups.map(([name, trips]) => {
                  const expanded = name === expandedDestination;
                  const groupId = `sidebar-destination-${trips[0].id}`;
                  return (
                    <li key={name}>
                      <button
                        type="button"
                        aria-expanded={expanded}
                        data-sidebar-item=""
                        aria-controls={groupId}
                        onClick={() => setGroupSelection({ pathname, name: expanded ? null : name })}
                        className="flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-left text-sm font-semibold text-foreground hover:bg-surface-hover pointer-coarse:min-h-11"
                      >
                        {compact && (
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
                        {onTripList && !drawer && trips.length > 1 && <span aria-hidden="true" className="text-xs font-normal tabular-nums text-muted">{trips.length}</span>}
                        <ChevronRight size={15} aria-hidden="true" className={`shrink-0 text-muted ${expanded ? 'rotate-90' : ''}`} />
                      </button>
                      <ul id={groupId} aria-label={`${name} 일정`} hidden={!expanded} className="pb-1.5">
                        {trips.map((trip) => (
                          <TripLink key={trip.id} trip={trip} active={trip.id === activeTrip?.id} onNavigate={onSidebarNavigate} />
                        ))}
                      </ul>
                    </li>
                  );
                })}
              </ul>
            )}
            {listStatus === 'success' && hasMore && (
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
            )}
          </nav>
        </div>

        <div className={`mt-auto shrink-0 py-2 ${sidebarOpen ? 'px-2.5' : 'flex flex-col items-center'}`}>
          {isGuest ? (
            <div className={`flex items-center gap-1 ${sidebarOpen ? '' : 'flex-col-reverse'}`}>
              <GuestLoginLink
                label={<><CircleUserRound size={19} strokeWidth={1.7} aria-hidden /><span>로그인</span>{sidebarOpen && <ChevronRight size={15} aria-hidden />}</>}
                className={`flex items-center rounded-[10px] font-semibold text-text-2 transition-colors hover:bg-surface-hover ${sidebarOpen
                  ? 'min-h-11 flex-1 gap-2 px-2 text-sm [&>svg:last-child]:ml-auto'
                  : 'size-11 flex-col justify-center gap-1 text-[11px]'}`}
              />
              <ThemeToggle />
            </div>
          ) : <AvatarMenu rail={!sidebarOpen} />}
        </div>
      </aside>
    </>
  );
}
