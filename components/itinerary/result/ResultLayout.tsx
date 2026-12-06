'use client';

import { useState, useRef, useEffect, useCallback, useId } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Check, ChevronUp, Ellipsis, Info, List, Map as MapIcon, MessageCircle, Pencil, Share2, Tags, Trash2, X } from 'lucide-react';
import { normalizeText } from '@/lib/utils/text';
import { useItineraryStore } from '@/lib/stores/useItineraryStore';
import type { ItineraryStep } from '@/lib/types/itinerary';
import { formatBudget, isUnrealisticLeg } from '@/lib/utils/format';
import { displayName } from '@/lib/utils/placeName';
import { nightsLabel } from '@/lib/utils/tripStatus';
import { finalizeItinerary, shareItinerary, updateItinerary } from '@/lib/data/itineraryService';
import Toast from '@/components/common/Toast';
import ConfirmModal from '@/components/common/ConfirmModal';
import EditItineraryModal from './EditItineraryModal';
import TimelinePanel from './TimelinePanel';
import CostSummaryLine from './CostSummaryLine';
import BudgetOptions from './BudgetOptions';
import MapPanel from './MapPanel';
import { clearTripChatStart } from '@/lib/hooks/useTripChat';
import { continueItineraryChat } from '@/lib/data/tripChatService';
import { ROUTES } from '@/lib/routes';

/** LLM 태그 뒤쪽은 서로 비슷하거나 일정에 없는 장소라 앞쪽만 보이고 나머지는 "+N"으로 접는다. */
const MAX_VISIBLE_TAGS = 6;
const ACTION_ITEM = 'flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] font-semibold hover:bg-surface-hover disabled:opacity-50 pointer-coarse:min-h-11';

function formatTripPeriod(start: string, end: string) {
  const [year, month, day] = start.split('-').map(Number);
  const [endYear, endMonth, endDay] = end.split('-').map(Number);
  const first = `${year}. ${month}. ${day}`;
  if (start === end) return first;
  const last = endYear === year
    ? `${endMonth}. ${endDay}`
    : `${endYear}. ${endMonth}. ${endDay}`;
  return `${first} – ${last}`;
}

function daysUntilExpiry(iso: string): number {
  const diff = new Date(iso).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / 86400000));
}

function toMinutes(time: string | null): number | null {
  if (!time) return null;
  const [h, m] = time.split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
}

function hasTimeAnomaly(steps: ItineraryStep[]): boolean {
  const byDay = new Map<number, ItineraryStep[]>();
  for (const s of steps) {
    const list = byDay.get(s.dayNumber) ?? [];
    list.push(s);
    byDay.set(s.dayNumber, list);
  }
  for (const daySteps of byDay.values()) {
    const ordered = [...daySteps].sort((a, b) => a.stepOrder - b.stepOrder);
    let prevEnd: number | null = null;
    for (const s of ordered) {
      const start = toMinutes(s.startTime);
      if (start != null && prevEnd != null && start < prevEnd) return true;
      const end = toMinutes(s.endTime);
      if (end != null) prevEnd = end;
    }
  }
  return false;
}

export default function ResultLayout() {
  const router = useRouter();
  const { currentItinerary, selectedDay, selectedStepId, setSelectedDay, setSelectedStep, setCurrentItinerary,
    applyInfoEdit, alternativeError, clearAlternativeError,
    deleteStepAction, isEditingSteps, stepError, clearStepError,
    patchItinerarySummary, removeItinerary, isDeleting } = useItineraryStore();
  const [mobileView, setMobileView] = useState<'itinerary' | 'map'>('itinerary');
  const [tripInfoOpen, setTripInfoOpen] = useState(true);
  const [actionsOpen, setActionsOpen] = useState(false);
  const tripInfoId = useId();
  const actionsId = useId();
  const actionsRef = useRef<HTMLDivElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const [finalizing, setFinalizing] = useState(false);
  const [finalizeError, setFinalizeError] = useState<string | null>(null);
  const [finalizeConfirmOpen, setFinalizeConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [stepToDelete, setStepToDelete] = useState<ItineraryStep | null>(null);
  const [sharing, setSharing] = useState(false);
  const [openingChat, setOpeningChat] = useState(false);
  const [shareNotice, setShareNotice] = useState<string | null>(null);
  const shareNoticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pendingShare, setPendingShare] = useState<{ itineraryId: number; url: string; days: number } | null>(null);

  const flashShareNotice = useCallback((message: string) => {
    setShareNotice(message);
    if (shareNoticeTimer.current) clearTimeout(shareNoticeTimer.current);
    shareNoticeTimer.current = setTimeout(() => setShareNotice(null), 4000);
  }, []);

  const handleShare = useCallback(async () => {
    if (!currentItinerary || sharing) return;
    setSharing(true);
    setPendingShare(null);
    try {
      const { shareToken, expiresAt } = await shareItinerary(currentItinerary.id);
      const url = `${window.location.origin}/shared/${shareToken}`;
      const days = daysUntilExpiry(expiresAt);
      try {
        await navigator.clipboard.writeText(url);
        flashShareNotice(`공유 링크가 복사됐어요 · ${days}일 후 만료`);
      } catch {
        // Safari는 서버 응답을 기다린 뒤의 클립보드 쓰기를 막아서, 링크를 남겨 두고 한 번 더 누르게 한다.
        setPendingShare({ itineraryId: currentItinerary.id, url, days });
      }
    } catch (e) {
      flashShareNotice(e instanceof Error ? e.message : '공유 링크 생성에 실패했어요.');
    }
    setSharing(false);
  }, [currentItinerary, sharing, flashShareNotice]);

  const copyPendingShare = useCallback(async () => {
    if (!pendingShare) return;
    try {
      await navigator.clipboard.writeText(pendingShare.url);
      setPendingShare(null);
      flashShareNotice(`공유 링크가 복사됐어요 · ${pendingShare.days}일 후 만료`);
    } catch {
      flashShareNotice('복사하지 못했어요. 아래 링크를 길게 눌러 복사해 주세요.');
    }
  }, [pendingShare, flashShareNotice]);

  const [editOpen, setEditOpen] = useState(false);
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const handleSaveEdit = useCallback(async (payload: { title: string; tags: string[]; totalBudget?: number }) => {
    if (!currentItinerary) return;
    setEditBusy(true);
    setEditError(null);
    try {
      const updated = await updateItinerary(currentItinerary.id, payload);
      applyInfoEdit(updated);
      patchItinerarySummary(updated.id, { title: updated.title, tags: updated.tags });
      setEditOpen(false);
    } catch (e) {
      setEditError(e instanceof Error ? e.message : '수정에 실패했어요. 새로고침 후 다시 시도해주세요.');
    }
    setEditBusy(false);
  }, [currentItinerary, applyInfoEdit, patchItinerarySummary]);

  const handleFinalize = useCallback(async () => {
    if (!currentItinerary) return;
    setFinalizing(true);
    setFinalizeError(null);
    try {
      const updated = await finalizeItinerary(currentItinerary.id);
      setCurrentItinerary(updated);
      patchItinerarySummary(updated.id, { status: updated.status });
      setEditMode(false);
    } catch (e) {
      // 실패를 삼키면 버튼이 아무 반응 없는 것처럼 보인다.
      setFinalizeError(e instanceof Error ? e.message : '일정 확정에 실패했어요. 잠시 후 다시 시도해주세요.');
    }
    setFinalizing(false);
    setFinalizeConfirmOpen(false);
  }, [currentItinerary, setCurrentItinerary, patchItinerarySummary]);

  const handleDeleteItinerary = useCallback(async () => {
    if (!currentItinerary) return;
    setDeleteError(null);
    try {
      await removeItinerary(currentItinerary.id);
      setDeleteConfirmOpen(false);
      router.push(ROUTES.trips);
    } catch (e) {
      setDeleteConfirmOpen(false);
      setDeleteError(e instanceof Error ? e.message : '일정 삭제에 실패했어요.');
    }
  }, [currentItinerary, removeItinerary, router]);

  const handleConfirmDeleteStep = useCallback(async () => {
    if (!currentItinerary || !stepToDelete) return;
    await deleteStepAction(currentItinerary.id, stepToDelete.id);
    setStepToDelete(null);
  }, [currentItinerary, stepToDelete, deleteStepAction]);

  useEffect(() => () => {
    if (shareNoticeTimer.current) clearTimeout(shareNoticeTimer.current);
  }, []);

  useEffect(() => {
    if (!actionsOpen) return;
    function dismissOutside(event: PointerEvent) {
      if (!actionsRef.current?.contains(event.target as Node)) setActionsOpen(false);
    }
    document.addEventListener('pointerdown', dismissOutside);
    return () => document.removeEventListener('pointerdown', dismissOutside);
  }, [actionsOpen]);

  function chooseAction(action: () => void) {
    moreButtonRef.current?.focus();
    setActionsOpen(false);
    action();
  }

  // 탭 여러 개를 띄워도 어느 여행인지 구분되게 한다. 컴포넌트 <title>은 레이아웃 metadata 제목과
  // head에 함께 올라가 어느 쪽이 적용될지 보장되지 않아 직접 바꾼다.
  const pageTitle = currentItinerary
    ? `${normalizeText(currentItinerary.title) || currentItinerary.destination} · SHG trip`
    : null;
  useEffect(() => {
    if (pageTitle) document.title = pageTitle;
  }, [pageTitle]);

  const timelineRef = useRef<HTMLDivElement>(null);
  const wideLayout = () => window.matchMedia('(min-width: 64rem)').matches;

  function revealStep(stepId: number) {
    const timeline = timelineRef.current;
    const card = timeline?.querySelector<HTMLElement>(`[data-step-id="${stepId}"]`);
    if (!card) return;
    const dayHeader = timeline?.querySelector<HTMLElement>('[data-day-navigation]');
    card.style.scrollMarginTop = `${(dayHeader?.offsetHeight ?? 0) + 8}px`;
    card.scrollIntoView({ block: 'nearest' });
  }

  function selectMarker(stepId: number) {
    setSelectedStep(stepId);
    if (wideLayout()) revealStep(stepId);
  }

  function changeMobileView(view: 'itinerary' | 'map') {
    if (view === mobileView) return;
    setMobileView(view);
    if (view === 'itinerary' && selectedStepId != null) {
      requestAnimationFrame(() => revealStep(selectedStepId));
    }
  }

  async function openFollowUp() {
    if (!currentItinerary || openingChat) return;
    setOpeningChat(true);
    try {
      await continueItineraryChat(currentItinerary.id);
      clearTripChatStart();
      router.push(ROUTES.newTrip);
    } catch (error) {
      setOpeningChat(false);
      flashShareNotice(error instanceof Error ? error.message : '상담을 열지 못했어요.');
    }
  }

  if (!currentItinerary) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <p className="text-muted">일정을 찾을 수 없어요</p>
      </div>
    );
  }

  const { destination, startDate, endDate, totalBudget, tags } = currentItinerary;
  const title = normalizeText(currentItinerary.title) || destination;
  // 서버 합계는 모르는 금액을 0원으로 더하지 않는다. 옛 응답에만 아래 화면 합산을 쓴다.
  const costSummary = currentItinerary.costSummary ?? null;
  const hasSteps = currentItinerary.steps.length > 0;
  // 과거 데이터에는 없는 필드다.
  const qualityNotices = currentItinerary.qualityNotices ?? [];

  // 이동비를 빼면 렌터카/택시 여행 지출이 과소 표시된다.
  // 대안 선택이 바로 반영되게 steps에서 합산한다.
  const estimatedTotal = currentItinerary.steps.reduce(
    (sum, s) => sum + (s.estimatedCost ?? 0) + (s.transportationCost ?? 0), 0);
  const budgetPct = totalBudget && totalBudget > 0
    ? Math.round((estimatedTotal / totalBudget) * 100)
    : null;
  const overBudget = budgetPct != null && budgetPct > 100;

  const timeAnomaly = hasTimeAnomaly(currentItinerary.steps);
  const unrealisticLeg = currentItinerary.steps.some(
    (s) => isUnrealisticLeg(s.transportationMode, s.transportationDistance),
  );
  const shownPendingShare = pendingShare?.itineraryId === currentItinerary.id ? pendingShare : null;

  return (
    <div className={`flex min-w-0 flex-col lg:h-full ${mobileView === 'map' ? 'min-h-full' : ''}`}>
      {editMode && (
        <div className="border-b border-accent-soft bg-accent-soft px-4 py-2 text-center text-xs font-semibold text-accent-weak-fg sm:px-6">
          편집 모드 · 끌어서 순서를 바꾸거나 다른 날로 옮기고, 장소를 넣거나 지울 수 있어요. 바꾼 날의 시간은 이동 시간에 맞춰 다시 정해요. 숙소·공항 자리는 그대로예요.
        </div>
      )}

      {shareNotice && (
        <div role="status" className="border-b border-accent-soft bg-accent-soft px-4 py-2 text-center text-xs font-semibold text-accent-weak-fg sm:px-6">
          {shareNotice}
        </div>
      )}

      <p role="status" className="sr-only">
        {shownPendingShare
          ? `자동 복사가 안 됐어요. ${navigator.clipboard ? '링크 복사 버튼을 눌러 주세요.' : '링크를 길게 눌러 복사해 주세요.'}`
          : ''}
      </p>
      {shownPendingShare && (
        <div className="flex items-center gap-2 border-b border-accent-soft bg-accent-soft px-4 py-2 text-xs font-semibold text-accent-weak-fg sm:px-6">
          <p className="min-w-0 flex-1">
            자동 복사가 안 됐어요 · {shownPendingShare.days}일 후 만료
            <span className="mt-0.5 block select-all break-all font-medium">{shownPendingShare.url}</span>
          </p>
          {navigator.clipboard && (
            <button
              type="button"
              onClick={copyPendingShare}
              className="min-h-[32px] shrink-0 rounded-lg bg-accent px-3 font-bold text-accent-fg transition-[filter] hover:brightness-105"
            >
              링크 복사
            </button>
          )}
          <button
            type="button"
            onClick={() => setPendingShare(null)}
            aria-label="공유 링크 닫기"
            className="min-h-[32px] shrink-0 rounded-lg p-1.5 transition-colors hover:bg-surface-hover"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      {(timeAnomaly || unrealisticLeg) && (
        <div className="px-4 py-2 bg-warn-bg border-b border-warn-border flex items-start gap-2 text-xs text-warn-fg">
          <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" aria-hidden="true" />
          <span>
            일부 장소의 위치·시간 정보가 정확하지 않을 수 있어요.
            {timeAnomaly && ' 일정 시간 순서를 확인해 주세요.'}
            {unrealisticLeg && ' 이동 거리가 비정상적으로 큰 구간이 있어요.'}
            {' '}대안 선택으로 다른 장소로 바꿀 수 있어요.
          </span>
        </div>
      )}

      <div data-trip-workspace className="relative flex flex-1 flex-col border-y border-card-border bg-card-bg lg:isolate lg:grid lg:min-h-72 lg:grid-cols-[minmax(20.5rem,43fr)_minmax(0,57fr)] lg:grid-rows-[minmax(0,1fr)] lg:rounded-xl lg:border">
        <header className="z-20 flex min-w-0 items-start justify-between gap-2 border-b border-card-border px-3 py-2.5 max-[374px]:grid max-[374px]:grid-cols-[minmax(0,1fr)_auto_auto] max-[374px]:items-center max-[374px]:gap-y-1 lg:pointer-events-none lg:col-start-2 lg:row-start-1 lg:self-start lg:gap-3 lg:border-none lg:p-3.5">
          <div data-trip-info className={`relative min-w-0 max-[374px]:contents lg:pointer-events-auto lg:rounded-xl lg:border lg:border-card-border lg:bg-card-bg lg:shadow-sm ${tripInfoOpen ? 'flex-1 lg:max-w-[15.5rem] lg:p-3.5' : ''}`}>
            <button
              type="button"
              aria-expanded={tripInfoOpen}
              aria-controls={tripInfoId}
              aria-label={tripInfoOpen ? '여행 정보 접기' : '여행 정보 펼치기'}
              className={`flex min-h-9 items-center gap-1.5 rounded-lg text-muted hover:bg-surface-hover hover:text-foreground pointer-coarse:min-h-11 ${tripInfoOpen ? 'absolute -top-1 right-0 size-9 justify-center max-[374px]:static max-[374px]:col-start-2 max-[374px]:row-start-1 lg:top-1.5 lg:right-1.5 pointer-coarse:size-11' : 'px-2.5 text-xs font-semibold max-[374px]:col-span-2 max-[374px]:row-start-1 max-[374px]:justify-self-start'}`}
              onClick={() => setTripInfoOpen((open) => !open)}
            >
              {tripInfoOpen ? <ChevronUp size={15} aria-hidden="true" /> : <><Info size={15} aria-hidden="true" /> 여행 정보</>}
            </button>
            <h1 className={tripInfoOpen
              ? 'pr-9 text-[21px] font-extrabold leading-tight tracking-[-0.035em] break-words text-foreground max-[374px]:col-start-1 max-[374px]:row-start-1 max-[374px]:pr-0 lg:text-[23px]'
              : 'sr-only'}>
              {title}
            </h1>
            <div
              id={tripInfoId}
              hidden={!tripInfoOpen}
              className="mt-1.5 max-h-[min(13rem,35dvh)] overflow-y-auto overscroll-contain [scrollbar-width:thin] max-[374px]:col-span-full max-[374px]:row-start-2 max-[374px]:mt-0"
            >
              <p className="text-xs font-medium tabular-nums text-muted">
                {formatTripPeriod(startDate, endDate)} · {nightsLabel(startDate, endDate)}
              </p>
              <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[13px] text-muted empty:hidden">
                {costSummary && <CostSummaryLine summary={costSummary} budget={totalBudget} compact />}
                {!costSummary && (totalBudget != null || estimatedTotal > 0) && (
                  <span className={overBudget ? 'font-semibold text-danger' : undefined}>
                    추정 <b className="tabular-nums text-foreground">{formatBudget(estimatedTotal)}원</b>
                    {totalBudget != null && (
                      <> / 예산 <span className="tabular-nums">{formatBudget(totalBudget)}원{budgetPct != null && ` (약 ${budgetPct}%)`}</span></>
                    )}
                  </span>
                )}
                {!costSummary && estimatedTotal > 0 && (
                  <p className="basis-full text-xs text-muted-2">금액은 추정치입니다. 입장료·실제 가격 정보가 없는 항목은 카테고리 평균으로 계산했습니다.</p>
                )}
              </div>
              {currentItinerary.budgetComparison && totalBudget != null && (
                <BudgetOptions
                  comparison={currentItinerary.budgetComparison}
                  budget={totalBudget}
                  onEdit={(day) => {
                    setSelectedDay(day);
                    setMobileView('itinerary');
                    setEditMode(true);
                  }}
                  onBudgetEdit={() => setEditOpen(true)}
                />
              )}
              {tags && tags.length > 0 && (
                <details className="mt-2 text-xs text-muted-2">
                  <summary className="w-fit cursor-pointer font-semibold">여행 태그</summary>
                  <ul className="mt-1.5 flex flex-wrap gap-1">
                    {tags.slice(0, MAX_VISIBLE_TAGS).map((tag) => (
                      <li key={tag} className="rounded-md bg-surface-3 px-1.5 py-0.5">{tag}</li>
                    ))}
                    {tags.length > MAX_VISIBLE_TAGS && (
                      <li className="px-1 py-0.5" title={tags.slice(MAX_VISIBLE_TAGS).join(' · ')}>+{tags.length - MAX_VISIBLE_TAGS}</li>
                    )}
                  </ul>
                </details>
              )}
            </div>
          </div>

          <div data-trip-actions className="relative z-10 flex shrink-0 items-center gap-1 max-[374px]:col-start-3 max-[374px]:row-start-1 lg:pointer-events-auto lg:rounded-[10px] lg:border lg:border-card-border lg:bg-card-bg lg:p-1 lg:shadow-sm">
            <div
              ref={actionsRef}
              onBlur={(event) => {
                if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setActionsOpen(false);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && actionsOpen) {
                  event.stopPropagation();
                  setActionsOpen(false);
                  moreButtonRef.current?.focus();
                }
              }}
            >
              <button
                ref={moreButtonRef}
                type="button"
                aria-label="일정 더보기"
                aria-expanded={actionsOpen}
                aria-controls={actionsOpen ? actionsId : undefined}
                className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-hover hover:text-foreground pointer-coarse:size-11"
                onClick={() => setActionsOpen((open) => !open)}
              >
                <Ellipsis size={18} aria-hidden="true" />
              </button>
              {actionsOpen && (
                <div id={actionsId} className="absolute top-full right-0 mt-1.5 w-48 space-y-0.5 rounded-xl border border-card-border bg-card-bg p-1 shadow-lg">
                  {hasSteps && !editMode && (
                    <button type="button" className={ACTION_ITEM} onClick={() => chooseAction(() => {
                      setMobileView('itinerary');
                      setEditMode(true);
                    })}>
                      <Pencil size={15} aria-hidden="true" /> 일정 편집
                    </button>
                  )}
                  {editMode && currentItinerary.status === 'DRAFT' && (
                    <button type="button" className={ACTION_ITEM} disabled={finalizing || !hasSteps}
                      onClick={() => chooseAction(() => setFinalizeConfirmOpen(true))}>
                      <Check size={15} aria-hidden="true" /> 일정 확정
                    </button>
                  )}
                  <button type="button" className={ACTION_ITEM} disabled={sharing} onClick={() => chooseAction(handleShare)}>
                    <Share2 size={15} aria-hidden="true" /> {sharing ? '생성 중…' : '공유'}
                  </button>
                  {hasSteps && (
                    <button type="button" className={ACTION_ITEM} disabled={openingChat} onClick={() => chooseAction(openFollowUp)}>
                      <MessageCircle size={15} aria-hidden="true" /> {openingChat ? '상담 여는 중…' : '새 일정안 상담'}
                    </button>
                  )}
                  <button type="button" aria-label="제목·태그 편집 및 예산 변경" className={ACTION_ITEM} onClick={() => chooseAction(() => setEditOpen(true))}>
                    <Tags size={15} aria-hidden="true" /> 제목·태그·예산 편집
                  </button>
                  <button type="button" className={`${ACTION_ITEM} text-danger`} onClick={() => chooseAction(() => setDeleteConfirmOpen(true))}>
                    <Trash2 size={15} aria-hidden="true" /> 일정 삭제
                  </button>
                </div>
              )}
            </div>
            {editMode ? (
              <button type="button" aria-pressed="true" onClick={() => setEditMode(false)}
                className="min-h-9 rounded-lg bg-accent px-3 text-[13px] font-bold whitespace-nowrap text-accent-fg hover:bg-accent-hover pointer-coarse:min-h-11">
                편집 완료
              </button>
            ) : currentItinerary.status === 'DRAFT' ? (
              <button
                type="button"
                disabled={finalizing || !hasSteps}
                title={hasSteps ? undefined : '장소가 없는 일정은 확정할 수 없어요'}
                onClick={() => setFinalizeConfirmOpen(true)}
                className="min-h-9 rounded-lg bg-accent px-3 text-[13px] font-bold whitespace-nowrap text-accent-fg hover:bg-accent-hover disabled:opacity-50 pointer-coarse:min-h-11"
              >
                {finalizing ? '확정 중…' : '일정 확정'}
              </button>
            ) : currentItinerary.status === 'FINALIZED' && (
              <span className="rounded-lg bg-status-done-bg px-2.5 py-2 text-xs font-semibold text-status-done">확정됨</span>
            )}
          </div>
        </header>
        <div
          ref={timelineRef}
          role="region"
          aria-label="여행 일정"
          tabIndex={0}
          className="contents lg:col-start-1 lg:row-start-1 lg:block lg:min-w-0 lg:overflow-y-auto lg:overscroll-y-contain lg:[scrollbar-width:thin] lg:[scrollbar-color:color-mix(in_srgb,var(--muted-2)_45%,transparent)_transparent]"
        >
          <TimelinePanel
            itinerary={currentItinerary}
            selectedDay={selectedDay}
            selectedStepId={selectedStepId}
            onDayChange={(day) => {
              setSelectedDay(day);
              if (wideLayout() && timelineRef.current) timelineRef.current.scrollTop = 0;
            }}
            onStepClick={setSelectedStep}
            editMode={editMode}
            onRequestDeleteStep={setStepToDelete}
            qualityNotices={qualityNotices}
            detailView={mobileView}
            viewControls={(
              <div role="group" aria-label="일정·지도 보기" className="flex shrink-0 gap-0.5 rounded-lg bg-surface-3 p-0.5 lg:hidden">
                <button
                  type="button"
                  aria-pressed={mobileView === 'itinerary'}
                  onClick={() => changeMobileView('itinerary')}
                  className="flex min-h-10 items-center gap-1 rounded-[7px] px-2 text-xs font-bold text-muted aria-pressed:bg-card-bg aria-pressed:text-foreground pointer-coarse:min-h-11"
                >
                  <List size={14} aria-hidden="true" /> 일정
                </button>
                <button
                  type="button"
                  aria-pressed={mobileView === 'map'}
                  onClick={() => changeMobileView('map')}
                  className="flex min-h-10 items-center gap-1 rounded-[7px] px-2 text-xs font-bold text-muted aria-pressed:bg-card-bg aria-pressed:text-foreground pointer-coarse:min-h-11"
                >
                  <MapIcon size={14} aria-hidden="true" /> 지도
                </button>
              </div>
            )}
          />
        </div>
        {/* WebGL이 0×0으로 초기화되거나 리사이즈되지 않게 접힌 지도도 레이아웃 크기를 유지한다. */}
        <section
          aria-label="여행 지도"
          className={`min-h-72 min-w-0 flex-1 overflow-hidden lg:visible lg:relative lg:col-start-2 lg:row-start-1 lg:h-full lg:min-h-0 lg:rounded-r-xl lg:border-l lg:border-card-border ${mobileView === 'map' ? 'relative' : 'invisible absolute inset-x-0 top-0 h-72'}`}
        >
          <div className="absolute inset-0">
            <MapPanel
              steps={currentItinerary.steps}
              itineraryId={currentItinerary.id}
              selectedDay={selectedDay}
              selectedStepId={selectedStepId}
              onMarkerClick={selectMarker}
            />
          </div>
        </section>
      </div>

      {alternativeError && (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
          <div className="w-full max-w-md">
            <Toast
              title="대안을 변경하지 못했어요"
              description={alternativeError}
              onClose={clearAlternativeError}
            />
          </div>
        </div>
      )}

      {/* 낙관 반영은 이미 롤백된 상태다 */}
      {stepError && (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
          <div className="w-full max-w-md">
            <Toast
              title="편집을 반영하지 못했어요"
              description={stepError}
              onClose={clearStepError}
            />
          </div>
        </div>
      )}

      {finalizeError && (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
          <div className="w-full max-w-md">
            <Toast
              title="일정을 확정하지 못했어요"
              description={finalizeError}
              onClose={() => setFinalizeError(null)}
            />
          </div>
        </div>
      )}

      {deleteError && (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
          <div className="w-full max-w-md">
            <Toast
              title="일정을 삭제하지 못했어요"
              description={deleteError}
              onClose={() => setDeleteError(null)}
            />
          </div>
        </div>
      )}

      <ConfirmModal
        open={finalizeConfirmOpen}
        title="이 일정을 확정할까요?"
        message="확정 후에도 장소와 순서를 바꿀 수 있어요. 공유 링크에는 저장한 최신 일정이 표시돼요."
        confirmLabel="확정"
        busy={finalizing}
        onConfirm={handleFinalize}
        onCancel={() => { if (!finalizing) setFinalizeConfirmOpen(false); }}
      />

      <ConfirmModal
        open={deleteConfirmOpen}
        title="이 일정을 삭제할까요?"
        returnFocusRef={moreButtonRef}
        message="삭제한 일정은 되돌릴 수 없고, 공유 링크도 더 이상 열리지 않아요."
        confirmLabel="삭제"
        danger
        busy={isDeleting}
        onConfirm={handleDeleteItinerary}
        onCancel={() => { if (!isDeleting) setDeleteConfirmOpen(false); }}
      />

      <ConfirmModal
        open={stepToDelete != null}
        title="이 스톱을 삭제할까요?"
        message={stepToDelete?.place
          ? `'${displayName(stepToDelete.place)}'을(를) 일정에서 제거합니다. 남은 스톱의 이동 경로가 다시 계산돼요.`
          : '이 스톱을 일정에서 제거합니다.'}
        confirmLabel="삭제"
        danger
        busy={isEditingSteps}
        onConfirm={handleConfirmDeleteStep}
        onCancel={() => { if (!isEditingSteps) setStepToDelete(null); }}
      />

      {/* 폴링으로 currentItinerary가 교체돼도 편집값이 리셋되지 않게 key로 열 때만 재마운트한다 */}
      <EditItineraryModal
        key={editOpen ? 'edit-open' : 'edit-closed'}
        open={editOpen}
        returnFocusRef={moreButtonRef}
        initialTitle={normalizeText(currentItinerary.title) || destination}
        initialTags={tags ?? []}
        initialBudget={totalBudget}
        busy={editBusy}
        error={editError}
        onSave={handleSaveEdit}
        onCancel={() => { if (!editBusy) { setEditOpen(false); setEditError(null); } }}
      />
    </div>
  );
}
