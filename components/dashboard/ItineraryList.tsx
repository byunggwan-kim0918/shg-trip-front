'use client';

import { Fragment, useState, useRef, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, CalendarDays, CircleCheck, Globe2, Navigation, Plus, MoreHorizontal, Search, Trash2, X } from 'lucide-react';
import { scheduleMap, warmTrip } from '@/components/itinerary/result/warmMap';
import { destinationKey } from '@/components/trip-chat/travelIdeas';
import { proxyImageUrl } from '@/lib/utils/imageUrl';
import { normalizeText } from '@/lib/utils/text';
import { matchesTripQuery, toSearchTerm, tripTagLabel } from '@/lib/utils/tripSearch';
import type { ItinerarySummary } from '@/lib/types/itinerary';
import { useItineraryStore } from '@/lib/stores/useItineraryStore';
import ConfirmModal from '@/components/common/ConfirmModal';
import TabUnderline from '@/components/common/TabUnderline';
import Toast from '@/components/common/Toast';
import StatusDot from '@/components/common/StatusDot';
import DestinationThumbnail from '@/components/common/DestinationThumbnail';
import DashboardHeader from './DashboardHeader';
import TripSection from './TripSection';
import TripDayLinks, { useTripDays } from './TripDayLinks';
import {
  FILTER_TABS,
  type TripFilter,
  dateStatus,
  daysUntil,
  nightsLabel,
  shortDate,
} from '@/lib/utils/tripStatus';
import { ROUTES } from '@/lib/routes';
import styles from './itineraryList.module.css';

const icons = { all: Globe2, ongoing: Navigation, upcoming: CalendarDays, done: CircleCheck };

interface Props {
  itineraries: ItinerarySummary[];
}

function displayPeriod(start: string, end: string, now: Date) {
  const startYear = start.slice(0, 4);
  const endYear = end.slice(0, 4);
  if (startYear !== endYear) return `${startYear}. ${shortDate(start)} - ${endYear}. ${shortDate(end)}`;
  const current = Number(startYear) === now.getFullYear();
  const day = (date: string) => current
    ? `${shortDate(date)} (${'일월화수목금토'[new Date(date).getUTCDay()]})` : shortDate(date);
  return (current ? '' : `${startYear}. `) + (start === end ? day(start) : `${day(start)} - ${day(end)}`);
}

function departureLabel(item: ItinerarySummary, now: Date) {
  if (dateStatus(item, now) === 'done') return '최근 여행';
  const days = daysUntil(item.startDate, now);
  if (days < 0) return `여행 ${1 - days}일차`;
  if (days === 0) return '오늘 출발';
  if (days === 1) return '내일 출발';
  return `출발까지 ${days}일`;
}

function useToday() {
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const midnight = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    const timer = window.setTimeout(() => setToday(new Date()), midnight.getTime() - Date.now());
    return () => window.clearTimeout(timer);
  }, [today]);
  return today;
}

export default function ItineraryList({ itineraries }: Props) {
  const router = useRouter();
  const { removeItinerary, isDeleting, isLoading, itineraryPagination, loadOlderItineraries } = useItineraryStore();

  const [filter, setFilter] = useState<TripFilter>('all');
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const now = useToday();
  const term = toSearchTerm(query);
  const hasMore = itineraryPagination.nextPage !== null;
  const [menu, setMenu] = useState<number | null>(null);
  const cardMenuRef = useRef<HTMLDivElement>(null);
  const [deleteTarget, setDeleteTarget] = useState<ItinerarySummary | null>(null);
  // 삭제 확인은 메뉴 항목에서 열리고 그 항목은 바로 사라지므로, 닫은 뒤에는 그 카드의 메뉴 버튼으로 돌아간다.
  const menuButtons = useRef(new Map<number, HTMLButtonElement>());
  const deleteReturnRef = useRef<HTMLElement | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    function dismissOutside(e: Event) {
      if (!cardMenuRef.current?.contains(e.target as Node)) setMenu(null);
    }
    if (menu === null) return;
    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('focusin', dismissOutside);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside);
      document.removeEventListener('focusin', dismissOutside);
    };
  }, [menu]);

  const loaded = useMemo(() => [...itineraries, ...itineraryPagination.older], [itineraries, itineraryPagination.older]);
  const hasTrips = loaded.length > 0;
  useEffect(() => {
    if (hasTrips) return scheduleMap();
  }, [hasTrips]);

  const covers = useMemo(() => {
    const byCity = new Map<string, ItinerarySummary[]>();
    for (const trip of loaded) {
      const key = destinationKey(trip.destination);
      if (!key || !proxyImageUrl(trip.coverImage)) continue;
      const group = byCity.get(key);
      if (group) group.push(trip);
      else byCity.set(key, [trip]);
    }
    return byCity;
  }, [loaded]);

  // 같은 날의 일정은 저장 순서를 유지한다. 지난 여행은 가장 최근에 다녀온 순서로 찾는다.
  const ordered = useMemo(() => {
    const groups: Record<Exclude<TripFilter, 'all'>, ItinerarySummary[]> = { ongoing: [], upcoming: [], done: [] };
    for (const trip of loaded) groups[dateStatus(trip, now)].push(trip);
    groups.upcoming.sort((a, b) => a.startDate.localeCompare(b.startDate));
    groups.done.sort((a, b) => b.endDate.localeCompare(a.endDate));
    return { ...groups, all: [...groups.ongoing, ...groups.upcoming, ...groups.done] };
  }, [loaded, now]);
  const overview = !term && filter === 'all';
  const featured = overview ? ordered.all[0] : undefined;
  const days = useTripDays(ordered.all[0]?.id);
  const filtered = useMemo(() => term
    ? ordered[filter].filter(trip => matchesTripQuery(trip, term))
    : ordered[filter], [ordered, filter, term]);
  const sections = useMemo(() => {
    if (!overview && filter !== 'done') return [{ label: '', items: filtered }];
    const active = [...ordered.ongoing, ...ordered.upcoming];
    const activeLabel = !ordered.ongoing.length ? '다가오는 여행'
      : ordered.upcoming.length ? '이번 여행과 다음 여행' : '여행 중';
    const groups = overview && active.length ? [{ label: activeLabel, items: active }] : [];
    const archive = new Map<string, ItinerarySummary[]>();
    for (const trip of overview ? ordered.done : filtered) {
      const year = trip.endDate.slice(0, 4);
      if (!archive.has(year)) archive.set(year, []);
      archive.get(year)!.push(trip);
    }
    for (const [year, items] of archive) {
      const label = archive.size > 1 ? `${year}년 여행` : '지난 여행';
      groups.push({ label, items });
    }
    return groups.filter(group => group.items.length);
  }, [filtered, filter, ordered, overview]);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteError(null);
    try {
      await removeItinerary(deleteTarget.id);
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : '일정 삭제에 실패했어요. 다시 시도해주세요.');
    }
    setDeleteTarget(null);
  };

  const renderCardMenu = (item: ItinerarySummary) => (
    <div
      className={styles.options}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && menu === item.id) {
          event.stopPropagation();
          setMenu(null);
          menuButtons.current.get(item.id)?.focus();
        }
      }}
      ref={menu === item.id ? cardMenuRef : undefined}
    >
      <button
        ref={(el) => { if (el) menuButtons.current.set(item.id, el); else menuButtons.current.delete(item.id); }}
        type="button"
        aria-label="일정 메뉴"
        aria-expanded={menu === item.id}
        onClick={(e) => {
          e.stopPropagation();
          if (menu !== item.id) e.currentTarget.closest('article')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          setMenu(menu === item.id ? null : item.id);
        }}
        className={styles.menuButton}
      >
        <MoreHorizontal aria-hidden />
      </button>
      {menu === item.id && (
        <button
          type="button"
          className={styles.deleteAction}
          onClick={() => {
            deleteReturnRef.current = menuButtons.current.get(item.id) ?? null;
            setMenu(null);
            setDeleteTarget(item);
          }}
        >
          <Trash2 size={15} aria-hidden /> 삭제
        </button>
      )}
    </div>
  );

  // 본문 버튼과 메뉴·사진 출처를 형제로 두어 키보드로 메뉴를 열 때 일정으로 이동하지 않는다.
  const variants = useMemo(() => {
    const counts = new Map<string, number>();
    return new Map(ordered.all.map(item => {
      const city = destinationKey(item.destination);
      const index = counts.get(city) ?? 0;
      counts.set(city, index + 1);
      return [item.id, index] as const;
    }));
  }, [ordered]);

  const renderTrip = (item: ItinerarySummary) => {
    const primary = item === featured;
    const city = normalizeText(item.destination);
    const title = normalizeText(item.title) || city;
    const period = displayPeriod(item.startDate, item.endDate, now);
    const status = dateStatus(item, now);
    const isDraft = status === 'upcoming' && item.status === 'DRAFT';
    const action = status === 'done' ? '일정 다시 보기' : isDraft ? '계획 이어보기' : '일정 보기';
    const duration = nightsLabel(item.startDate, item.endDate);
    const tags = [...new Set((item.tags ?? []).map(tripTagLabel))]
      .filter(tag => tag && tag !== duration && tag !== city && !title.includes(tag)
        && !(primary && days?.some(day => day.stops.slice(0, 2).some(stop => stop.name === tag))));
    const notes = [
      (!primary || days?.length === 0) && !title.includes(city) && city,
      !title.includes(duration) && duration,
      ...tags.map(tag => `#${tag}`),
    ].filter(Boolean).slice(0, 2).join(' · ');

    return (
      <article key={item.id} className={styles.trip}>
        <button type="button" onPointerEnter={warmTrip} onFocus={warmTrip} onPointerDown={warmTrip} onClick={() => router.push(ROUTES.trip(item.id))}
          aria-label={`${title} · ${period} · ${action}`}
          className={styles.openTrip} />
        <div className={styles.cover}>
          <DestinationThumbnail city={city} trip={item} variant={variants.get(item.id)}
            regionalCovers={covers.get(destinationKey(item.destination))} />
        </div>
        {primary && <span className={styles.departure}>{departureLabel(item, now)}</span>}
        {renderCardMenu(item)}
        <h2 title={title} className={styles.title}>{title}</h2>
        <p className={styles.period}>{period}</p>
        <div className={styles.details}>
          {notes && <span className="truncate" title={notes}>{notes}</span>}
          {(!primary || status === 'upcoming') && <StatusDot status={isDraft ? 'draft' : status} />}
        </div>
      </article>
    );
  };

  return (
    <div className={styles.root} data-short={loaded.length <= 4 ? loaded.length : undefined}>
      <DashboardHeader trips={loaded} search={(
        <form role="search" aria-label="내 여행 검색" onSubmit={(e) => e.preventDefault()} className={styles.search}
          onClick={() => searchRef.current?.focus()}>
          <Search size={17} className="shrink-0" aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            aria-label="여행지 또는 일정 이름, 월, 태그 검색"
            placeholder="여행지, 월, 태그로 검색"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && !e.nativeEvent.isComposing) setQuery('');
            }}
            className="h-full min-w-0 flex-1 bg-transparent text-base text-foreground outline-none sm:text-sm"
          />
          {query && <button type="button" aria-label="검색어 지우기" className={styles.clear}
            onClick={() => setQuery('')}><X size={16} /></button>}
        </form>
      )}>
        <div className={styles.headingGroup}>
          <h1 className={styles.heading}>내 여행</h1>
          <span aria-live="polite" aria-atomic="true" className="text-sm font-medium text-muted">{overview && hasMore ? itineraryPagination.total : filtered.length}개</span>
        </div>
        <button type="button" onClick={() => router.push(ROUTES.newTrip)}
          className={styles.add}>
          <Plus size={16} strokeWidth={2.25} /> 새 여행
        </button>
        <div className={styles.filters} role="group" aria-label="여행 상태">
          {FILTER_TABS.map(({ key, label }) => {
            const Icon = icons[key];
            return (
              <button type="button" key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
                <Icon size={20} strokeWidth={1.7} aria-hidden />{label}
                {filter === key && <TabUnderline />}
              </button>
            );
          })}
        </div>
      </DashboardHeader>

      {sections.map(({ label, items }, index) => (
        <Fragment key={label}>
          <TripSection label={label} carousel={overview} count={items.length}>
            {items.map(renderTrip)}
          </TripSection>
          {index === 0 && featured && (
            <TripDayLinks key={featured.id} id={featured.id} days={days}
              city={normalizeText(featured.destination)} startDate={featured.startDate}
              title={normalizeText(featured.title) || normalizeText(featured.destination)}
              today={dateStatus(featured, now) === 'ongoing' ? 1 - daysUntil(featured.startDate, now) : 0} />
          )}
        </Fragment>
      ))}

      {filtered.length === 0 && itineraryPagination.status !== 'loading' && (
        <div className={styles.empty} role="status">
          <p>{hasMore ? '불러온 여행에는 없어요' : term ? '일치하는 여행이 없어요'
            : filter === 'upcoming' ? '예정된 여행이 없어요' : filter === 'ongoing' ? '지금 여행 중인 일정이 없어요' : '아직 지난 여행이 없어요'}</p>
          {!hasMore && <button type="button" onClick={() => { setQuery(''); setFilter('all'); searchRef.current?.focus(); }}>
            전체 여행 보기 <ArrowUpRight size={16} />
          </button>}
        </div>
      )}
      {hasMore && (
        <div className="mt-6 flex flex-col items-center gap-1.5">
          {itineraryPagination.status === 'error' && <p role="status" className="text-xs text-muted">이전 여행을 불러오지 못했어요.</p>}
          <button
            type="button"
            disabled={isLoading || isDeleting || itineraryPagination.status === 'loading'}
            onClick={() => void loadOlderItineraries()}
            className="min-h-11 rounded-[10px] border border-card-border bg-card-bg px-4 text-[13px] font-semibold text-text-2 hover:bg-surface-hover disabled:opacity-60"
          >
            {itineraryPagination.status === 'loading' ? '여행을 불러오는 중…' : term ? '이전 여행에서 더 찾기' : '여행 더 보기'}
          </button>
        </div>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        returnFocusRef={deleteReturnRef}
        title="이 일정을 삭제할까요?"
        message={`'${deleteTarget?.title ?? deleteTarget?.destination ?? ''}' 일정을 삭제해요. 삭제한 일정은 되돌릴 수 없고, 공유 링크도 더 이상 열리지 않아요.`}
        confirmLabel="삭제"
        danger
        busy={isDeleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      {deleteError && (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
          <div className="w-full max-w-md">
            <Toast title="일정을 삭제하지 못했어요" description={deleteError} onClose={() => setDeleteError(null)} />
          </div>
        </div>
      )}
    </div>
  );
}

