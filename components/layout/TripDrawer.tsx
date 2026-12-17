'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronRight, MapPin, Plus, Search, X, CircleUserRound } from 'lucide-react';
import GuestLoginLink from '@/components/auth/GuestLoginLink';
import ThemeToggle from '@/components/common/ThemeToggle';
import { ROUTES } from '@/lib/routes';
import { useAuthStore } from '@/lib/stores';
import { useItineraryStore } from '@/lib/stores/useItineraryStore';
import { matchesTripQuery, toSearchTerm } from '@/lib/utils/tripSearch';
import { TripGroups, TripLink, TripNavMore, destinationName, type SidebarTrip } from './TripGroups';
import AvatarMenu from './AvatarMenu';

function isComposing(event: KeyboardEvent) {
  return event.isComposing || event.keyCode === 229;
}

export default function TripDrawer({ detail, onDismiss, readyTrip, onDetails }: {
  detail: boolean;
  onDismiss: (navigating?: boolean) => void;
  readyTrip: number | null;
  onDetails?: () => void;
}) {
  const isGuest = useAuthStore((s) => s.user?.guest === true);
  const closeButton = useRef<HTMLButtonElement>(null);
  const { itineraries, currentItinerary, itineraryPagination, listStatus, loadItineraries } = useItineraryStore();
  const router = useRouter();
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  const [query, setQuery] = useState('');
  const [selection, setSelection] = useState<string | null>();

  useEffect(() => {
    void loadItineraries();
  }, [loadItineraries]);

  useLayoutEffect(() => {
    closeButton.current?.focus({ preventScroll: true });
  }, []);

  const trips = useMemo(() => {
    const items: SidebarTrip[] = [...itineraries, ...itineraryPagination.older];
    // 첫 페이지에 없거나 목록 응답이 늦어도 보고 있는 일정의 최신 제목과 상태를 유지한다.
    if (currentItinerary && pathname === ROUTES.trip(currentItinerary.id)) {
      const index = items.findIndex(item => item.id === currentItinerary.id);
      if (index < 0) items.push(currentItinerary);
      else items[index] = currentItinerary;
    }
    return items;
  }, [itineraries, itineraryPagination.older, currentItinerary, pathname]);

  const activeTrip = trips.find((trip) => pathname === ROUTES.trip(trip.id));
  const activeDestination = activeTrip ? destinationName(activeTrip) : null;
  const expandedDestination = selection === undefined ? activeDestination : selection;
  const searchTerm = toSearchTerm(query);
  const hasMore = itineraryPagination.nextPage !== null;
  const results = searchTerm ? trips.filter((trip) => matchesTripQuery(trip, searchTerm)) : [];

  useEffect(() => {
    if (!activeDestination || searchTerm) return;
    const nav = navRef.current;
    const link = nav?.querySelector('[aria-current="page"]');
    if (!nav || !link) return;
    const row = link.getBoundingClientRect();
    const list = nav.getBoundingClientRect();
    if (row.top < list.top) nav.scrollTop += row.top - list.top;
    else if (row.bottom > list.bottom) nav.scrollTop += row.bottom - list.bottom;
  }, [activeDestination, listStatus, searchTerm]);

  function close() {
    onDismiss();
  }

  function navigate() {
    onDismiss(true);
  }

  return (
    <>
      <div className="shg-backdrop-in fixed inset-0 z-30 bg-black/40" onClick={close} aria-hidden="true" />
      <div
        id="app-sidebar"
        role="dialog"
        aria-modal="true"
        aria-labelledby="trip-drawer-title"
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || isComposing(event.nativeEvent)) return;
          // 계정 메뉴와 그 창을 닫는 Escape가 서랍까지 닫으면 포커스를 잃는다.
          if (!event.currentTarget.contains(event.target as Node)
            || event.currentTarget.querySelector('[data-account-menu][aria-expanded="true"]')) return;
          event.preventDefault();
          event.stopPropagation();
          close();
        }}
        className={`fixed z-40 flex flex-col overflow-y-auto overscroll-contain [container-type:size] px-2 pt-2 pb-[max(.5rem,env(safe-area-inset-bottom))] shadow-2xl ${detail
          ? 'inset-0 m-auto h-[min(40rem,100dvh_-_1.5rem)] w-[min(29rem,100%_-_1.5rem)] rounded-2xl bg-card-bg'
          : 'trip-drawer inset-y-0 right-0 w-[min(360px,92vw)] bg-surface'}`}
      >
        <div className="flex min-h-14 shrink-0 items-center gap-1 pr-1.5 pl-4 max-[359px]:gap-0 max-[359px]:px-1">
          <h2 id="trip-drawer-title" className="text-xl font-bold tracking-[-0.035em] text-foreground">내 여행</h2>
          <Link href={ROUTES.trips} onNavigate={navigate}
            className="mr-auto inline-flex min-h-11 items-center gap-0.5 rounded-lg px-1 text-[13px] font-medium text-muted hover:text-accent">
            전체 보기 <ChevronRight size={14} aria-hidden />
          </Link>
          {detail ? (
            <Link href={ROUTES.newTrip} onNavigate={navigate}
              className="inline-flex min-h-11 items-center gap-1 rounded-lg px-1 text-[13px] font-semibold text-accent-weak-fg hover:bg-surface-hover">
              <Plus size={15} aria-hidden />새 여행
            </Link>
          ) : (
            <Link href="/trips" onNavigate={navigate} className="inline-flex min-h-11 items-center rounded-lg px-1 text-[13px] font-semibold hover:bg-surface-hover sm:hidden">
              여행 코스
            </Link>
          )}
          <button ref={closeButton} type="button" aria-label="내 여행 닫기" onClick={close}
            className="grid size-11 shrink-0 place-content-center rounded-lg text-muted hover:bg-surface-hover">
            <X size={20} aria-hidden />
          </button>
        </div>

        <div className="flex min-h-[10rem] flex-1 flex-col">
          <div className="shrink-0 px-4 pb-2">
            {readyTrip != null && (
              <div role="status">
                <Link href={ROUTES.trip(readyTrip)} replace onNavigate={navigate}
                  className="mb-2 flex min-h-11 items-center justify-between rounded-lg bg-accent-soft px-3 text-sm font-semibold text-accent-weak-fg">
                  완성된 일정 보기 <ChevronRight size={16} aria-hidden />
                </Link>
              </div>
            )}
            <div className={onDetails ? 'items-end gap-2 [@media(max-height:25rem)]:flex' : undefined}>
              {onDetails && (
                <button type="button" aria-haspopup="dialog" onClick={onDetails}
                  className="flex min-h-11 w-full items-center gap-3 rounded-lg bg-surface-3 px-3 text-left text-[13px] hover:bg-surface-hover [@media(max-height:25rem)]:w-auto lg:hidden">
                  <span className="min-w-0 flex-1 truncate font-semibold text-foreground [@media(max-height:25rem)]:hidden">
                    {activeTrip?.title || activeDestination || '현재 여행'}
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-0.5 font-medium text-accent-weak-fg">
                    여행 상세 정보 <ChevronRight size={14} aria-hidden />
                  </span>
                </button>
              )}
              <form
                role="search"
                aria-label="내 여행 검색"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (listStatus !== 'success' || !results[0]) return;
                  navigate();
                  if (results[0].id !== activeTrip?.id) router.push(ROUTES.trip(results[0].id));
                }}
                className="mt-1.5 flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-[10px] border border-sidebar-border bg-field px-2.5 text-muted focus-within:border-accent pointer-coarse:min-h-11"
              >
                <Search size={15} className="shrink-0" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="여행지 또는 일정 이름"
                  placeholder="여행지 또는 일정 이름"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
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
                    setQuery('');
                  }}
                  className="min-w-0 flex-1 bg-transparent py-1 text-base text-foreground placeholder:text-muted-2 outline-none md:text-[13px]"
                />
              </form>
            </div>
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
                    {detail && <div className="size-[38px] rounded-[9px] bg-surface-3" />}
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
                    <TripLink key={trip.id} trip={trip} active={trip.id === activeTrip?.id} showDestination onNavigate={navigate} />
                  ))}
                </ul>
              ) : (
                <p role="status" className="px-1 py-3 text-[13px] text-muted">
                  {hasMore ? '불러온 목록에 일치하는 여행이 없어요.' : '일치하는 여행이 없어요.'}
                </p>
              )
            ) : (
              <TripGroups trips={trips} activeTrip={activeTrip} expandedDestination={expandedDestination}
                onToggle={setSelection}
                onNavigate={navigate} variant={detail ? 'compact' : 'drawer'} />
            )}
            {listStatus === 'success' && <TripNavMore navRef={navRef} />}
          </nav>
        </div>

        <div className="mt-auto shrink-0 px-2.5 py-2">
          {isGuest ? (
            <div className="flex items-center gap-1">
              <GuestLoginLink
                label={<><CircleUserRound size={19} strokeWidth={1.7} aria-hidden />로그인<ChevronRight className="ml-auto" size={15} aria-hidden /></>}
                className="flex min-h-11 flex-1 items-center gap-2 rounded-[10px] px-2 text-sm font-semibold text-text-2 hover:bg-surface-hover"
              />
              <ThemeToggle />
            </div>
          ) : <AvatarMenu />}
        </div>
      </div>
    </>
  );
}
