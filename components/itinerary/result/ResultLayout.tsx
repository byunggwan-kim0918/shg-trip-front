'use client';

import { useState, useRef, useEffect, useCallback, useId } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Ellipsis, MessageCircle, Pencil, Share2, Tags, Trash2, X } from 'lucide-react';
import styles from './workspace.module.css';
import { normalizeText } from '@/lib/utils/text';
import { useItineraryStore } from '@/lib/stores/useItineraryStore';
import { groupStepsByDay, type ItineraryStep } from '@/lib/types/itinerary';
import { formatBudget, toMinutes } from '@/lib/utils/format';
import { displayName } from '@/lib/utils/placeName';
import { fetchItinerary, finalizeItinerary, shareItinerary, updateItinerary } from '@/lib/data/itineraryService';
import Toast from '@/components/common/Toast';
import ConfirmModal from '@/components/common/ConfirmModal';
import EditItineraryModal from './EditItineraryModal';
import TripWorkspace, { type WorkspaceView } from './TripWorkspace';
import { parseQualityNotices } from '@/lib/utils/qualityNotices';
import CostSummaryLine, { costSummaryDetails } from './CostSummaryLine';
import BudgetOptions from './BudgetOptions';
import { clearTripChatStart } from '@/lib/hooks/useTripChat';
import { hasTripInput } from '@/lib/tripChat/recovery';
import { continueItineraryChat, fetchCurrentTripChat, TripChatError } from '@/lib/data/tripChatService';
import { ROUTES } from '@/lib/routes';

const ACTION_ITEM = 'flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] font-semibold hover:bg-surface-hover disabled:opacity-50 pointer-coarse:min-h-11';

function daysUntilExpiry(iso: string): number {
  const diff = new Date(iso).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / 86400000));
}

function overlappingVisits(steps: ItineraryStep[]) {
  return groupStepsByDay(steps).flatMap(({ dayNumber, steps: visits }) => {
    for (let i = 1; i < visits.length; i++) {
      const start = toMinutes(visits[i].startTime);
      const end = toMinutes(visits[i - 1].endTime);
      if (start == null || end == null || start >= end) continue;
      const place = visits[i].place;
      const label = place ? displayName(place) : (i + 1) + '번째 장소';
      return [`${dayNumber}일차 ${label} 방문 시간이 앞 일정과 겹쳐요.`];
    }
    return [];
  });
}

export default function ResultLayout() {
  const router = useRouter();
  const { currentItinerary, newResultId, markResultSeen, selectedDay, selectedStepId, setSelectedDay, setSelectedStep, refreshCurrentItinerary,
    applyInfoEdit, alternativeError, clearAlternativeError,
    deleteStepAction, isEditingSteps, isSelectingAlternative, stepError, clearStepError,
    patchItinerarySummary, removeItinerary, isDeleting } = useItineraryStore();
  const [editBusy, setEditBusy] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const saving = isEditingSteps || isSelectingAlternative || editBusy || finalizing;
  useEffect(() => {
    if (!saving) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saving]);
  const showIntro = newResultId != null && currentItinerary?.id === newResultId;
  useEffect(() => {
    if (showIntro) markResultSeen(newResultId);
  }, [showIntro, newResultId, markResultSeen]);

  const [mobileView, setMobileView] = useState<WorkspaceView>('itinerary');
  const [actionsOpen, setActionsOpen] = useState(false);
  const actionsId = useId();
  const actionsRef = useRef<HTMLDivElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const [finalizeError, setFinalizeError] = useState<string | null>(null);
  const [finalizeConfirmOpen, setFinalizeConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [stepToDelete, setStepToDelete] = useState<ItineraryStep | null>(null);
  const [sharing, setSharing] = useState(false);
  const [chatConflict, setChatConflict] = useState<'draft' | 'empty' | null>(null);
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
    const { fillRevision } = useItineraryStore.getState();
    setSharing(true);
    setShareNotice(null);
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
      // 최초 링크 발급은 서버 버전을 바꾼다. 같은 화면에 머물며 편집하지 않았을 때만 동기화한다.
      if (currentItinerary.revision != null) {
        const fresh = await fetchItinerary(currentItinerary.id).catch(() => null);
        const state = useItineraryStore.getState();
        if (fresh?.id === currentItinerary.id && fresh.revision != null && fresh.revision > currentItinerary.revision &&
            state.fillRevision === fillRevision && state.currentItinerary === currentItinerary &&
            !state.isEditingSteps && !state.isSelectingAlternative) {
          refreshCurrentItinerary(fresh);
        }
      }
    } catch (e) {
      flashShareNotice(e instanceof Error ? e.message : '공유 링크 생성에 실패했어요.');
    }
    setSharing(false);
  }, [currentItinerary, sharing, flashShareNotice, refreshCurrentItinerary]);

  const copyPendingShare = useCallback(async () => {
    if (!pendingShare) return;
    try {
      await navigator.clipboard.writeText(pendingShare.url);
      setPendingShare(null);
      flashShareNotice(`공유 링크가 복사됐어요 · ${pendingShare.days}일 후 만료`);
    } catch {
      flashShareNotice('복사하지 못했어요. 링크를 길게 눌러 복사해 주세요.');
    }
  }, [pendingShare, flashShareNotice]);

  const [editOpen, setEditOpen] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const handleSaveEdit = useCallback(async (payload: { title: string; tags: string[]; totalBudget?: number }) => {
    if (!currentItinerary) return;
    setEditBusy(true);
    setEditError(null);
    try {
      const updated = await updateItinerary(currentItinerary.id, payload);
      if (useItineraryStore.getState().currentItinerary?.id !== currentItinerary.id) return;
      if (updated.id !== currentItinerary.id) throw new Error('일정이 일치하지 않아요. 새로고침 후 다시 확인해 주세요.');
      applyInfoEdit(updated);
      patchItinerarySummary(updated.id, { title: updated.title, tags: updated.tags });
      setEditOpen(false);
    } catch (e) {
      setEditError(e instanceof Error ? e.message : '수정에 실패했어요. 새로고침 후 다시 시도해주세요.');
    } finally {
      setEditBusy(false);
    }
  }, [currentItinerary, applyInfoEdit, patchItinerarySummary]);

  const handleFinalize = useCallback(async () => {
    if (!currentItinerary) return;
    setFinalizing(true);
    setFinalizeError(null);
    try {
      const updated = await finalizeItinerary(currentItinerary.id);
      if (useItineraryStore.getState().currentItinerary?.id !== currentItinerary.id) return;
      if (updated.id !== currentItinerary.id) throw new Error('일정이 일치하지 않아요. 새로고침 후 다시 확인해 주세요.');
      refreshCurrentItinerary(updated);
      patchItinerarySummary(updated.id, { status: updated.status, title: updated.title });
      setEditMode(false);
    } catch (e) {
      // 실패를 삼키면 버튼이 아무 반응 없는 것처럼 보인다.
      setFinalizeError(e instanceof Error ? e.message : '일정 확정에 실패했어요. 잠시 후 다시 시도해주세요.');
    } finally {
      setFinalizing(false);
      setFinalizeConfirmOpen(false);
    }
  }, [currentItinerary, refreshCurrentItinerary, patchItinerarySummary]);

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
    if (actionsOpen) moreButtonRef.current?.focus();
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

  function resumeChat() {
    clearTripChatStart();
    router.push(ROUTES.newTrip);
  }

  async function openFollowUp() {
    if (!currentItinerary || openingChat) return;
    const active = () => useItineraryStore.getState().currentItinerary?.id === currentItinerary.id;
    setOpeningChat(true);
    try {
      await continueItineraryChat(currentItinerary.id);
      if (active()) resumeChat();
    } catch (error) {
      if (!active()) return;
      if (error instanceof TripChatError && error.stale && error.code === 'PLANNING_009') {
        const current = await fetchCurrentTripChat().catch(() => undefined);
        if (!active()) return;
        if (current === undefined) flashShareNotice('진행 중인 대화를 확인할 수 없어요. 잠시 후 다시 시도해 주세요.');
        else if (!current) flashShareNotice('이전 대화가 종료됐어요. 이 일정에서 다시 시작해 주세요.');
        else if (current.status === 'CONFIRMED') flashShareNotice('이전 생성 요청을 확인한 뒤 다시 시도해 주세요.');
        else setChatConflict(hasTripInput(current) ? 'draft' : 'empty');
        return;
      }
      flashShareNotice(error instanceof Error ? error.message : '대화를 열지 못했어요.');
    } finally {
      setOpeningChat(false);
    }
  }

  if (!currentItinerary) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <p className="text-muted">일정을 찾을 수 없어요</p>
      </div>
    );
  }

  const startEditing = () => {
    setMobileView('itinerary');
    setEditMode(true);
  };
  const { totalBudget } = currentItinerary;
  // 서버 합계는 모르는 금액을 0원으로 더하지 않는다. 옛 응답에만 아래 화면 합산을 쓴다.
  const costSummary = currentItinerary.costSummary ?? null;
  const hasSteps = currentItinerary.steps.length > 0;
  // 과거 데이터에는 없는 필드다.
  const qualityNotices = parseQualityNotices([
    ...overlappingVisits(currentItinerary.steps),
    ...currentItinerary.qualityNotices ?? [],
  ]);

  // 이동비를 빼면 렌터카/택시 여행 지출이 과소 표시된다.
  // 대안 선택이 바로 반영되게 steps에서 합산한다.
  const estimatedTotal = currentItinerary.steps.reduce(
    (sum, s) => sum + (s.estimatedCost ?? 0) + (s.transportationCost ?? 0), 0);
  const costDetails = costSummary ? costSummaryDetails(costSummary) : [];
  const budgetComparison = totalBudget == null ? null : currentItinerary.budgetComparison;
  const budgetPct = totalBudget && totalBudget > 0
    ? Math.round((estimatedTotal / totalBudget) * 100)
    : null;
  const overBudget = budgetPct != null && budgetPct > 100;

  const shownPendingShare = pendingShare?.itineraryId === currentItinerary.id ? pendingShare : null;

  return (
    <div className={`flex min-w-0 flex-col lg:h-full ${mobileView === 'map' ? 'min-h-full' : ''}`}>
      {shareNotice && !shownPendingShare && (
        <div role="status" className="pointer-events-none fixed inset-x-4 bottom-6 z-50 mx-auto w-fit max-w-md rounded-xl bg-foreground px-4 py-2.5 text-center text-[13px] font-medium text-background shadow-lg">
          {shareNotice}
        </div>
      )}

      {shownPendingShare && (
        <div className="fixed inset-x-3 bottom-5 z-50 mx-auto flex max-w-lg items-center gap-2 rounded-xl bg-card-bg px-4 py-3 text-[13px] font-medium text-foreground shadow-lg">
          <p role="status" className="min-w-0 flex-1">
            {shareNotice || '자동 복사가 안 됐어요'} · {shownPendingShare.days}일 후 만료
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

      <TripWorkspace
        navigation={{ busy: saving || isDeleting }}
        key={currentItinerary.id}
        itinerary={currentItinerary}
        initialInfoOpen={showIntro}
        selectedDay={selectedDay}
        selectedStepId={selectedStepId}
        onDayChange={setSelectedDay}
        onSelectStep={setSelectedStep}
        mobileView={mobileView}
        onMobileViewChange={setMobileView}
        editMode={editMode}
        onRequestDeleteStep={setStepToDelete}
        qualityNotices={qualityNotices}
        summary={(
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 empty:hidden">
            {costSummary && <CostSummaryLine summary={costSummary} budget={totalBudget} />}
            {!costSummary && (totalBudget != null || estimatedTotal > 0) && (
              <span className={overBudget ? 'font-semibold text-danger' : undefined}>
                약 <b className="tabular-nums text-foreground">{formatBudget(estimatedTotal)}원</b>
                {totalBudget != null && (
                  <> / 예산 <span className="tabular-nums">{formatBudget(totalBudget)}원{budgetPct != null && ` (약 ${budgetPct}%)`}</span></>
                )}
              </span>
            )}
          </div>
        )}
        details={costDetails.length > 0 || budgetComparison ? (
          <div className="space-y-2 text-xs leading-relaxed text-muted">
            {costDetails.length > 0 && (
              <ul className="space-y-1">{costDetails.map((text, index) => <li key={index}>{text}</li>)}</ul>
            )}
            {budgetComparison && totalBudget != null && (
              <BudgetOptions
                comparison={budgetComparison}
                budget={totalBudget}
                onEdit={(day) => {
                  setSelectedDay(day);
                  setMobileView('itinerary');
                  setEditMode(true);
                }}
                onBudgetEdit={() => setEditOpen(true)}
              />
            )}
          </div>
        ) : undefined}
        actions={(
          <>
            {hasSteps && !editMode && (
              <button type="button" className={styles.quick} onClick={() => chooseAction(startEditing)}>
                <Pencil size={16} aria-hidden /> 일정 편집
              </button>
            )}
            <button type="button" disabled={sharing || saving} className={styles.quick} onClick={() => chooseAction(handleShare)}>
              <Share2 size={16} aria-hidden /> {sharing ? '생성 중…' : '공유'}
            </button>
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
                disabled={saving}
                aria-expanded={actionsOpen}
                aria-controls={actionsOpen ? actionsId : undefined}
                className="grid size-10 place-items-center rounded-full text-text-2 hover:bg-surface-hover hover:text-foreground pointer-coarse:size-11 lg:pointer-fine:size-9"
                onClick={() => setActionsOpen((open) => !open)}
              >
                <Ellipsis size={21} aria-hidden="true" />
              </button>
              {actionsOpen && (
                <div data-trip-menu id={actionsId} className="absolute top-full right-0 mt-1.5 w-52 max-w-[calc(100vw-2rem)] max-h-[65dvh] overflow-y-auto space-y-0.5 rounded-xl border border-card-border bg-card-bg p-1 shadow-lg">
                  {hasSteps && !editMode && (
                    <button type="button" className={styles.menuOnly + ' ' + ACTION_ITEM} onClick={() => chooseAction(startEditing)}>
                      <Pencil size={15} aria-hidden="true" /> 일정 편집
                    </button>
                  )}
                  {editMode && currentItinerary.status === 'DRAFT' && (
                    <button type="button" className={ACTION_ITEM} disabled={saving || !hasSteps}
                      onClick={() => chooseAction(() => setFinalizeConfirmOpen(true))}>
                      <Check size={15} aria-hidden="true" /> 일정 확정
                    </button>
                  )}
                  <button type="button" className={styles.menuOnly + ' ' + ACTION_ITEM} disabled={sharing || saving} onClick={() => chooseAction(handleShare)}>
                    <Share2 size={15} aria-hidden="true" /> {sharing ? '생성 중…' : '공유'}
                  </button>
                  {hasSteps && (
                    <button type="button" className={ACTION_ITEM} disabled={openingChat} onClick={() => chooseAction(openFollowUp)}>
                      <MessageCircle size={15} aria-hidden="true" /> {openingChat ? '대화 여는 중…' : '대화로 새 일정 만들기'}
                    </button>
                  )}
                  <button type="button" className={ACTION_ITEM} onClick={() => chooseAction(() => setEditOpen(true))}>
                    <Tags size={15} aria-hidden="true" /> 제목·태그 편집 및 예산 변경
                  </button>
                  <button type="button" className={`${ACTION_ITEM} text-danger`} onClick={() => chooseAction(() => setDeleteConfirmOpen(true))}>
                    <Trash2 size={15} aria-hidden="true" /> 일정 삭제
                  </button>
                </div>
              )}
            </div>
            {editMode ? (
              <button type="button" disabled={saving} aria-pressed="true" onClick={() => setEditMode(false)}
                className="min-h-10 rounded-xl bg-accent px-4 lg:pointer-fine:min-h-9 lg:pointer-fine:px-3.5 text-[13px] font-semibold whitespace-nowrap text-accent-fg hover:bg-accent-hover pointer-coarse:min-h-11">
                편집 완료
              </button>
            ) : currentItinerary.status === 'DRAFT' ? (
              <button
                type="button"
                disabled={saving || !hasSteps}
                title={hasSteps ? undefined : '장소가 없는 일정은 확정할 수 없어요'}
                onClick={() => setFinalizeConfirmOpen(true)}
                className="min-h-10 rounded-xl bg-accent px-4 lg:pointer-fine:min-h-9 lg:pointer-fine:px-3.5 text-[13px] font-semibold whitespace-nowrap text-accent-fg hover:bg-accent-hover disabled:opacity-50 pointer-coarse:min-h-11"
              >
                {finalizing ? '확정 중…' : '일정 확정'}
              </button>
            ) : currentItinerary.status === 'FINALIZED' && (
              <span className="rounded-lg bg-status-done-bg px-2.5 py-2 text-xs font-semibold text-status-done">확정됨</span>
            )}
          </>
        )}
      />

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
        open={chatConflict !== null}
        title={chatConflict === 'empty' ? '새 여행 입력 화면이 열려 있어요' : '작성 중인 여행이 있어요'}
        message={chatConflict === 'empty'
          ? '아직 입력한 조건이 없어요. 입력 화면을 열어도 이 일정은 자동으로 복사되지 않아요.'
          : '진행 중인 대화를 먼저 확인해 주세요. 이 일정은 그대로 남아 있어요.'}
        confirmLabel={chatConflict === 'empty' ? '입력 화면 열기' : '대화 이어가기'}
        cancelLabel="일정에 머물기"
        returnFocusRef={moreButtonRef}
        onConfirm={resumeChat}
        onCancel={() => setChatConflict(null)}
      />

      <ConfirmModal
        open={finalizeConfirmOpen}
        title="일정 확정"
        message="확정은 취소할 수 없습니다. 확정 후에도 장소와 순서는 바꿀 수 있고, 공유 링크에는 최신 일정이 표시됩니다."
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
        title="일정에서 이 장소를 뺄까요?"
        message={stepToDelete?.place && currentItinerary?.revision != null
          ? `‘${displayName(stepToDelete.place)}’ 방문을 삭제하면 바로 저장돼요. 다른 변경을 저장하거나 화면을 벗어나면 되돌릴 수 없어요.`
          : '삭제하면 바로 저장돼요. 남은 구간의 이동 시간을 다시 계산해요.'}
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
        initialTitle={normalizeText(currentItinerary.title) || currentItinerary.destination}
        initialTags={currentItinerary.tags ?? []}
        initialBudget={totalBudget}
        busy={editBusy}
        error={editError}
        onSave={handleSaveEdit}
        onCancel={() => { if (!editBusy) { setEditOpen(false); setEditError(null); } }}
      />
    </div>
  );
}
