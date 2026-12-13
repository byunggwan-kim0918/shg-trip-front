'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, MoreHorizontal, MapPinned, Search } from 'lucide-react';
import { normalizeText } from '@/lib/utils/text';
import { matchesTripQuery, toSearchTerm } from '@/lib/utils/tripSearch';
import type { ItinerarySummary } from '@/lib/types/itinerary';
import { useItineraryStore } from '@/lib/stores/useItineraryStore';
import ConfirmModal from '@/components/common/ConfirmModal';
import Toast from '@/components/common/Toast';
import StatusDot from '@/components/common/StatusDot';
import TagChip from '@/components/common/TagChip';
import DestinationThumbnail from '@/components/common/DestinationThumbnail';
import EmptyState from '@/components/common/EmptyState';
import {
  FILTER_TABS,
  type TripFilter,
  matchesFilter,
  displayStatus,
  dateStatus,
  daysUntil,
  ddayLabel,
  dateRange,
  nightsLabel,
} from '@/lib/utils/tripStatus';
import { ROUTES } from '@/lib/routes';

interface Props {
  itineraries: ItinerarySummary[];
}

export default function ItineraryList({ itineraries }: Props) {
  const router = useRouter();
  const { removeItinerary, isDeleting, isLoading, itineraryPagination, loadOlderItineraries } = useItineraryStore();

  const [filter, setFilter] = useState<TripFilter>('all');
  const [query, setQuery] = useState('');
  const term = toSearchTerm(query);
  const hasMore = itineraryPagination.nextPage !== null;
  const [openCardMenuId, setOpenCardMenuId] = useState<number | null>(null);
  const cardMenuRef = useRef<HTMLDivElement>(null);
  const [deleteTarget, setDeleteTarget] = useState<ItinerarySummary | null>(null);
  // 삭제 확인은 메뉴 항목에서 열리고 그 항목은 바로 사라지므로, 닫은 뒤에는 그 카드의 메뉴 버튼으로 돌아간다.
  const menuButtons = useRef(new Map<number, HTMLButtonElement>());
  const deleteReturnRef = useRef<HTMLElement | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (cardMenuRef.current && !cardMenuRef.current.contains(e.target as Node)) setOpenCardMenuId(null);
    }
    if (openCardMenuId !== null) document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [openCardMenuId]);

  const filtered = useMemo(() => {
    const pool = term ? [...itineraries, ...itineraryPagination.older] : itineraries;
    return pool.filter((t) => matchesFilter(t, filter) && (!term || matchesTripQuery(t, term)));
  }, [itineraries, itineraryPagination.older, filter, term]);

  /** 현재 필터 안에서 여행 중인 일정, 없으면 시작일이 가장 가까운 예정 일정. */
  const hero = useMemo(() => {
    // 검색 결과는 한 가지 크기로 늘어놓아야 비교된다.
    if (term) return null;
    const ongoing = filtered.find((t) => dateStatus(t) === 'ongoing');
    if (ongoing) return ongoing;
    const upcoming = filtered
      .filter((t) => dateStatus(t) === 'upcoming')
      .sort((a, b) => daysUntil(a.startDate) - daysUntil(b.startDate));
    return upcoming[0] ?? null;
  }, [filtered, term]);

  const gridItems = useMemo(
    () => filtered.filter((t) => t.id !== hero?.id),
    [filtered, hero],
  );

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

  const renderCardMenu = (item: ItinerarySummary, buttonClassName: string) => (
    <div
      className="relative shrink-0"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && openCardMenuId === item.id) {
          event.stopPropagation();
          setOpenCardMenuId(null);
          menuButtons.current.get(item.id)?.focus();
        }
      }}
      ref={openCardMenuId === item.id ? cardMenuRef : undefined}
    >
      <button
        ref={(el) => { if (el) menuButtons.current.set(item.id, el); else menuButtons.current.delete(item.id); }}
        type="button"
        aria-label="일정 메뉴"
        aria-expanded={openCardMenuId === item.id}
        onClick={(e) => {
          e.stopPropagation();
          setOpenCardMenuId((prev) => (prev === item.id ? null : item.id));
        }}
        className={`relative after:absolute after:-inset-2 after:content-[''] flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${buttonClassName}`}
      >
        <MoreHorizontal size={15} />
      </button>
      {openCardMenuId === item.id && (
        <div
          className="absolute right-0 top-full z-10 mt-1 w-28 overflow-hidden rounded-[10px] border border-card-border bg-card-bg shadow-lg"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              deleteReturnRef.current = menuButtons.current.get(item.id) ?? null;
              setOpenCardMenuId(null);
              setDeleteTarget(item);
            }}
            className="min-h-[44px] w-full px-4 py-2.5 text-left text-sm text-danger transition-colors hover:bg-surface-hover"
          >
            삭제
          </button>
        </div>
      )}
    </div>
  );

  // 본문 버튼과 메뉴·사진 출처를 형제로 두어 키보드로 메뉴를 열 때 일정으로 이동하지 않는다.
  const renderTrip = (item: ItinerarySummary, featured = false) => {
    const title = normalizeText(item.title) || item.destination;
    const period = dateRange(item.startDate, item.endDate);
    const tags = item.tags.slice(0, featured ? 3 : 2);

    return (
      <article key={item.id}
        className={`relative flex min-w-0 overflow-hidden rounded-xl border border-card-border bg-card-bg transition-colors hover:border-muted-2 focus-within:border-accent ${featured ? 'mb-4 flex-col sm:flex-row' : 'flex-col'}`}>
        <button type="button" onClick={() => router.push(ROUTES.trip(item.id))}
          aria-label={`${title} · ${period}${featured ? ' · 가장 가까운 여행' : ''}`}
          className="absolute inset-0 cursor-pointer rounded-xl focus-visible:-outline-offset-2" />
        <div className={`pointer-events-none relative shrink-0 overflow-hidden bg-accent-soft [&_button]:pointer-events-auto ${featured ? 'h-32 sm:h-auto sm:min-h-48 sm:w-[38%]' : 'h-28'}`}>
          <div className="absolute inset-0">
            <DestinationThumbnail city={item.destination} trip={item} fallback={
              <div className="flex size-full items-center justify-center gap-2 px-4 text-accent">
                <MapPinned size={21} strokeWidth={1.6} aria-hidden />
                <span className="truncate text-lg font-semibold">{item.destination}</span>
              </div>
            } />
          </div>
        </div>
        <div className="pointer-events-none flex min-w-0 flex-1 flex-col justify-center gap-2.5 p-5 [overflow-wrap:anywhere]">
          <div className="flex min-h-7 items-center justify-between gap-2">
            <div className="flex min-w-0 items-baseline gap-2 text-[13px] font-semibold">
              <span className="truncate text-muted">{featured ? '가장 가까운 여행' : item.destination}</span>
              <span className="shrink-0 text-accent tabular-nums">{ddayLabel(item.startDate)}</span>
            </div>
            <div className="pointer-events-auto -mr-1">
              {renderCardMenu(item, 'text-muted hover:bg-surface-hover hover:text-foreground')}
            </div>
          </div>
          <h2 className={`line-clamp-2 text-balance font-bold leading-[1.4] tracking-[-0.015em] ${featured ? 'text-xl sm:text-2xl' : 'text-[17px]'}`}>{title}</h2>
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag, i) => <TagChip key={i} className="max-w-full">{tag}</TagChip>)}
            </div>
          )}
          <div className={`flex flex-wrap items-center justify-between gap-1.5 text-[13px] text-muted ${featured ? '' : 'mt-auto pt-1'}`}>
            <span className="tabular-nums">{featured && `${item.destination} · `}{period} · {nightsLabel(item.startDate, item.endDate)}</span>
            <StatusDot status={displayStatus(item)} />
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="mx-auto max-w-6xl px-1 py-2">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-baseline gap-2.5">
          <h1 className="text-[23px] font-extrabold tracking-[-0.02em] text-foreground">내 여행</h1>
          <span className="text-sm font-semibold text-muted">{itineraries.length}개</span>
        </div>
        <button
          type="button"
          onClick={() => router.push(ROUTES.newTrip)}
          className="flex min-h-11 items-center gap-1.5 rounded-[10px] bg-accent px-4 py-2.5 text-[13px] font-bold text-accent-fg transition-colors hover:bg-accent-hover"
        >
          <Plus size={15} strokeWidth={2.5} /> 새 여행
        </button>
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <div className="flex gap-1.5">
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(tab.key)}
              className={`min-h-10 rounded-full px-3 py-1.5 text-[13px] pointer-coarse:min-h-11 font-semibold transition-colors ${
                active ? 'bg-accent-soft text-accent-weak-fg ring-1 ring-accent-weak-fg/25' : 'bg-surface-3 text-muted hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
        </div>
        <form
          role="search"
          aria-label="내 여행 검색"
          onSubmit={(e) => e.preventDefault()}
          className="flex h-10 w-full items-center gap-2 rounded-[10px] border border-card-border bg-card-bg px-3 text-muted focus-within:border-accent sm:ml-auto sm:w-64 pointer-coarse:h-11"
        >
          <Search size={15} className="shrink-0" aria-hidden="true" />
          <input
            type="search"
            aria-label="여행지 또는 일정 이름"
            placeholder="여행지 또는 일정 이름"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && !e.nativeEvent.isComposing) setQuery('');
            }}
            className="min-w-0 flex-1 bg-transparent text-base text-foreground placeholder:text-muted-2 sm:text-[13px]"
          />
        </form>
      </div>

      {hero && renderTrip(hero, true)}

      {gridItems.length === 0 && hero ? null : gridItems.length === 0 ? (
        <div className="py-10" role="status">
          <EmptyState
            icon={MapPinned}
            title={!term ? '해당하는 여행이 없어요' : hasMore ? '불러온 여행에는 없어요' : '일치하는 여행이 없어요'}
            description={filter !== 'all' ? '다른 필터를 선택해보세요.'
              : !term ? '새 여행을 만들어보세요.' : hasMore ? '이전 여행까지 찾아보세요.' : '여행지나 일정 이름을 확인해 주세요.'}
            className="mx-auto max-w-sm"
          />
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))] gap-4">
          {gridItems.map(item => renderTrip(item))}
        </div>
      )}

      {term && hasMore && (
        <div className="mt-4 flex flex-col items-center gap-1.5">
          {itineraryPagination.status === 'error' && <p role="status" className="text-xs text-muted">이전 여행을 불러오지 못했어요.</p>}
          <button
            type="button"
            disabled={isLoading || isDeleting || itineraryPagination.status === 'loading'}
            onClick={() => void loadOlderItineraries()}
            className="min-h-11 rounded-[10px] border border-card-border bg-card-bg px-4 text-[13px] font-semibold text-text-2 hover:bg-surface-hover disabled:opacity-60"
          >
            {itineraryPagination.status === 'loading' ? '여행을 불러오는 중…' : '이전 여행에서 더 찾기'}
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

