'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Info, List, Map as MapIcon, Share2, Pencil, Trash2, X } from 'lucide-react';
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
import ItineraryCoverThumb from '../ItineraryCoverThumb';
import { clearTripChatStart } from '@/lib/hooks/useTripChat';
import { continueItineraryChat } from '@/lib/data/tripChatService';
import { ROUTES } from '@/lib/routes';

/** LLM 태그 뒤쪽은 서로 비슷하거나 일정에 없는 장소라 앞쪽만 보이고 나머지는 "+N"으로 접는다. */
const MAX_VISIBLE_TAGS = 6;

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
  const editButtonRef = useRef<HTMLButtonElement>(null);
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

  // 헤더 버튼과 모바일 고정 바가 확인 모달을 거쳐 같은 콜백을 쓴다.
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
      <header className="grid min-w-0 items-center gap-x-4 gap-y-2 px-4 pt-3 pb-3 lg:px-0 lg:pt-0 lg:pb-2 xl:grid-cols-[minmax(0,1fr)_auto]">
        <div className="flex min-w-0 items-start gap-3 sm:items-center">
          <ItineraryCoverThumb
            itinerary={currentItinerary}
            alt={normalizeText(currentItinerary.title) || destination}
            compact
            className="mt-0.5 self-start sm:mt-0 sm:self-center"
          />

          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-2">
              <h1 className="min-w-0 line-clamp-2 text-[23px] font-extrabold leading-tight tracking-[-0.03em] text-foreground sm:text-[26px]">
                {normalizeText(currentItinerary.title) || destination}
              </h1>
              <button
                ref={editButtonRef}
                type="button"
                onClick={() => setEditOpen(true)}
                className="relative mt-px shrink-0 rounded-[10px] p-1.5 text-muted-2 transition-colors after:absolute after:-inset-2 after:content-[''] hover:bg-surface-hover hover:text-foreground"
                aria-label="제목·태그 편집 및 예산 변경"
              >
                <Pencil size={15} aria-hidden="true" />
              </button>
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[13px] font-medium text-muted">
              <span className="tabular-nums">{startDate} – {endDate} · {nightsLabel(startDate, endDate)}</span>
              {costSummary && <CostSummaryLine summary={costSummary} budget={totalBudget} compact />}
              {!costSummary && totalBudget != null && (
                <span
                  className={overBudget ? 'font-semibold text-danger' : undefined}
                  title="입장료·식사비 데이터가 없는 항목은 카테고리 평균으로 추정합니다. 실제 지출과 다를 수 있습니다."
                >
                  {'추정 '}
                  <b className="text-foreground">{formatBudget(estimatedTotal)}원</b>
                  {' / 예산 '}<span className="tabular-nums">{formatBudget(totalBudget)}원{budgetPct != null && ` (약 ${budgetPct}%)`}</span>
                </span>
              )}
              {!costSummary && totalBudget == null && estimatedTotal > 0 && (
                <span title="입장료·식사비 데이터가 없는 항목은 카테고리 평균으로 추정합니다.">
                  {'추정 '}<b className="text-foreground">{formatBudget(estimatedTotal)}원</b>
                </span>
              )}
              {/* 데이터는 그대로 두고 표시만 줄인다. 편집 모달에서는 전체를 다룬다. */}
              {tags && tags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  {tags.slice(0, MAX_VISIBLE_TAGS).map((tag) => (
                    <span key={tag} className="rounded-md bg-surface-3 px-1.5 py-0.5 text-xs font-semibold text-muted-2">
                      {tag}
                    </span>
                  ))}
                  {tags.length > MAX_VISIBLE_TAGS && (
                    <span className="text-xs font-semibold text-muted-2" title={tags.slice(MAX_VISIBLE_TAGS).join(' · ')}>
                      +{tags.length - MAX_VISIBLE_TAGS}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="row-start-3 flex flex-wrap items-center gap-1.5 lg:row-auto xl:justify-end">
          <button
            type="button"
            onClick={() => setDeleteConfirmOpen(true)}
            className="order-last ml-auto grid size-9 place-items-center rounded-lg text-muted-2 transition-colors hover:bg-surface-hover hover:text-danger pointer-coarse:size-11 xl:order-first xl:ml-0"
            aria-label="일정 삭제"
            title="일정 삭제"
          >
            <Trash2 size={15} aria-hidden="true" />
          </button>
          {hasSteps && (
            <button type="button" disabled={openingChat}
              className="min-h-9 whitespace-nowrap rounded-lg border border-card-border bg-card-bg px-2.5 text-[13px] font-semibold hover:bg-surface-hover pointer-coarse:min-h-11"
              onClick={openFollowUp}>
              {openingChat ? '상담 여는 중…' : '새 일정안 상담'}
            </button>
          )}
          {hasSteps && (
            <button
              type="button"
              onClick={() => {
                setMobileView('itinerary');
                setEditMode((v) => !v);
              }}
              aria-pressed={editMode}
              className={`min-h-9 whitespace-nowrap rounded-lg border px-2.5 text-[13px] font-semibold transition-colors pointer-coarse:min-h-11 ${
                editMode
                  ? 'border-accent bg-accent text-accent-fg hover:brightness-105'
                  : 'border-card-border bg-card-bg text-text-2 hover:bg-surface-hover'
              }`}
            >
              {editMode ? '편집 완료' : '일정 편집'}
            </button>
          )}
          <button
            type="button"
            onClick={handleShare}
            disabled={sharing}
            className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-card-border bg-card-bg px-2.5 text-[13px] font-semibold text-text-2 transition-colors hover:bg-surface-hover disabled:opacity-50 pointer-coarse:min-h-11"
          >
            <Share2 size={14} aria-hidden="true" /> {sharing ? '생성 중...' : '공유'}
          </button>
          {currentItinerary.status === 'DRAFT' && (
            // 모바일은 하단 고정 확정 바가 맡으므로 헤더 버튼은 lg 이상에서만 보인다.
            <button
              type="button"
              disabled={finalizing || !hasSteps}
              title={hasSteps ? undefined : '장소가 없는 일정은 확정할 수 없어요'}
              onClick={() => setFinalizeConfirmOpen(true)}
              className="hidden min-h-9 whitespace-nowrap rounded-lg bg-accent px-3.5 text-[13px] font-bold text-accent-fg transition-[filter] hover:brightness-105 disabled:opacity-50 lg:block disabled:shadow-none"
            >
              {finalizing ? '확정 중...' : '일정 확정'}
            </button>
          )}
          {currentItinerary.status === 'FINALIZED' && (
            <span className="rounded-[10px] bg-status-done-bg px-3.5 py-2 text-[13px] font-semibold text-status-done">확정됨</span>
          )}
        </div>
        {!costSummary && estimatedTotal > 0 && (
          <p className="row-start-2 flex items-start gap-1.5 text-xs leading-snug text-muted-2 lg:col-span-full lg:row-auto">
            <Info className="mt-0.5 shrink-0" size={13} aria-hidden="true" />
            <span>금액은 추정치입니다. 입장료·실제 가격 정보가 없는 항목은 카테고리 평균으로 계산했습니다.</span>
          </p>
        )}
        {currentItinerary.budgetComparison && totalBudget != null && (
          <div className="col-span-full">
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
          </div>
        )}
      </header>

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

      <div className="flex flex-1 flex-col border-y border-card-border bg-surface-2 lg:grid lg:min-h-72 lg:grid-cols-[minmax(21rem,43fr)_minmax(0,57fr)] lg:overflow-hidden lg:rounded-xl lg:border">
        <div
          ref={timelineRef}
          role="region"
          aria-label="여행 일정"
          tabIndex={0}
          className="contents lg:block lg:min-w-0 lg:overflow-y-auto lg:overscroll-y-contain lg:[scrollbar-width:thin] lg:[scrollbar-color:color-mix(in_srgb,var(--muted-2)_45%,transparent)_transparent]"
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
        <section
          aria-label="여행 지도"
          className={`relative min-h-72 min-w-0 flex-1 overflow-hidden lg:block lg:h-full lg:min-h-0 lg:border-l lg:border-card-border ${mobileView === 'map' ? '' : 'hidden'}`}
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

      {currentItinerary.status === 'DRAFT' && (
        <div className="sticky bottom-0 z-20 shrink-0 border-t border-card-border bg-card-bg px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] lg:hidden">
          <button
            type="button"
            disabled={finalizing || !hasSteps}
            onClick={() => setFinalizeConfirmOpen(true)}
            className="min-h-11 w-full rounded-[10px] bg-accent py-2.5 text-[15px] font-bold text-accent-fg transition-[filter] hover:brightness-105 disabled:opacity-50 disabled:shadow-none"
          >
            {finalizing ? '확정 중...' : '일정 확정'}
          </button>
        </div>
      )}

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
        returnFocusRef={editButtonRef}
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
