'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Coffee, ArrowLeftRight, GripVertical } from 'lucide-react';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type Announcements,
  type ScreenReaderInstructions,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import type { AlternativeOption, DayGroup, Itinerary, ItineraryStep } from '@/lib/types/itinerary';
import { groupStepsByDay } from '@/lib/types/itinerary';
import { useItineraryStore } from '@/lib/stores/useItineraryStore';
import { formatBudget, formatDuration, isIntercityMode } from '@/lib/utils/format';
import { displayName } from '@/lib/utils/placeName';
import { getDayColor } from '@/lib/constants/dayColors';
import { parseQualityNotices } from '@/lib/utils/qualityNotices';
import StepCard from './StepCard';
import SortableStepCard from './SortableStepCard';
import AddPlacePanel from './AddPlacePanel';
import TransitInfo from './TransitInfo';
import { accessFareLabel, isEstimatedTravel } from '@/lib/itinerary/factLabels';
import QualityNotices from './QualityNotices';
import AlternativePreviewDialog from './AlternativePreviewDialog';

const FREE_TIME_THRESHOLD_MIN = 90;
const TAB_FADE = 'linear-gradient(to right, #000 calc(100% - 40px), transparent)';

const DRAG_INSTRUCTIONS: ScreenReaderInstructions = {
  draggable: '스페이스나 엔터로 집고, 위아래 화살표로 옮긴 뒤 다시 스페이스나 엔터로 놓아요. Esc를 누르면 취소돼요.',
};
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

interface TimelinePanelProps {
  itinerary: Itinerary;
  selectedDay: number;  // dayNumber (1-indexed)
  selectedStepId?: number | null;
  detailView?: 'itinerary' | 'map';
  viewControls?: ReactNode;
  onDayChange: (dayNumber: number) => void;
  onStepClick: (stepId: number) => void;
  editMode?: boolean;
  /** 상위(ResultLayout)가 ConfirmModal로 처리한다. */
  onRequestDeleteStep?: (step: ItineraryStep) => void;
  /** 공유 공개 뷰. 대안 선택·편집 힌트를 끄고 StepCard를 readOnly로 그린다. */
  readOnly?: boolean;
  /** 걸린 Day 탭에는 점을, 선택된 Day에는 그날 항목을 보인다.
   *  공유 공개 뷰는 보는 사람이 고칠 수 없는 정보라 넘기지 않는다. */
  qualityNotices?: string[];
}

function toMinutes(hhmm: string | null): number | null {
  if (!hhmm) return null;
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

function freeGapMinutes(prev: ItineraryStep, next: ItineraryStep): number {
  const end = toMinutes(prev.endTime);
  const start = toMinutes(next.startTime);
  if (end == null || start == null) return 0;
  return start - end - (next.transportationDuration ?? 0);
}

function formatGap(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}분`;
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`;
}

function tripDayDate(startDate: string, dayNumber: number) {
  const date = new Date(startDate);
  if (Number.isNaN(date.getTime())) return null;
  date.setUTCDate(date.getUTCDate() + dayNumber - 1);
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const weekday = WEEKDAYS[date.getUTCDay()];
  return { short: `${month}.${day}`, weekday, full: `${month}월 ${day}일 ${weekday}요일` };
}

export default function TimelinePanel({
  itinerary,
  selectedDay,
  selectedStepId,
  detailView,
  viewControls,
  onDayChange,
  onStepClick,
  editMode = false,
  onRequestDeleteStep,
  readOnly = false,
  qualityNotices = [],
}: TimelinePanelProps) {
  // alternativeError는 ResultLayout의 Toast에서 표시하므로 여기선 구독하지 않는다.
  const { expandedStepId, toggleExpandStep, selectAlternativeStep, isSelectingAlternative,
    clearAlternativeError, reportAlternativeError, reorderStepsAction, addStepAction, moveStepAction,
    isEditingSteps } = useItineraryStore();
  const [pendingSwap, setPendingSwap] = useState<{ stepId: number; alternativeId: number } | null>(null);
  const swapStepCardRef = useRef<HTMLElement | null>(null);
  const dayPanelId = useId();
  const dayGroups: DayGroup[] = groupStepsByDay(itinerary.steps);
  const currentGroup = dayGroups.find((g) => g.dayNumber === selectedDay) ?? dayGroups[0];

  // 6px 이동해야 드래그를 시작해 카드 클릭·스크롤과 구분한다.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // 탭이 화면 밖으로 넘치면 잘린 끝만 보여서 뒤에 날이 더 있다는 걸 알 수 없다.
  const tabListRef = useRef<HTMLDivElement>(null);
  const [moreTabsRight, setMoreTabsRight] = useState(false);
  useEffect(() => {
    const el = tabListRef.current;
    if (!el) return;
    const update = () => setMoreTabsRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    el.addEventListener('scroll', update, { passive: true });
    // observe 직후 한 번 호출되므로 첫 판정도 여기서 한다.
    const ro = new ResizeObserver(update);
    ro.observe(el);
    // 웹폰트가 늦게 오면 목록 폭은 그대로이고 탭 폭만 바뀐다.
    for (const tab of el.children) ro.observe(tab);
    return () => {
      el.removeEventListener('scroll', update);
      ro.disconnect();
    };
  }, [dayGroups.length]);

  if (!currentGroup) return detailView
    ? <p className="px-4 py-6 text-sm text-muted">이 일정에 방문할 장소가 없어요.</p>
    : null;

  // 기본 안내는 영어이고 내부 id를 읽는다.
  const placeName = (id: string | number) => {
    const place = currentGroup.steps.find((s) => s.id === Number(id))?.place;
    return place ? displayName(place) : '장소';
  };
  const positionOf = (id: string | number) => currentGroup.steps.findIndex((s) => s.id === Number(id)) + 1;
  const announcements: Announcements = {
    onDragStart: ({ active }) => `${placeName(active.id)}을(를) 집었어요. 지금 ${positionOf(active.id)}번째예요.`,
    onDragOver: ({ active, over }) =>
      over ? `${placeName(active.id)}이(가) ${positionOf(over.id)}번째 자리 위에 있어요.` : undefined,
    onDragEnd: ({ active, over }) =>
      over ? `${placeName(active.id)}을(를) ${positionOf(over.id)}번째로 옮겼어요.` : `${placeName(active.id)}을(를) 놓았어요.`,
    onDragCancel: ({ active }) => `${placeName(active.id)} 옮기기를 취소했어요.`,
  };

  const handleSelectAlternative = async (step: ItineraryStep, alt: AlternativeOption) => {
    clearAlternativeError();
    await selectAlternativeStep(itinerary.id, step.id, alt.id);
    setPendingSwap(null);
  };

  // 폴링·편집으로 스텝이나 대안이 사라지면 창도 닫힌다.
  const swapGroup = pendingSwap && dayGroups.find((g) => g.steps.some((s) => s.id === pendingSwap.stepId));
  const swapIndex = swapGroup ? swapGroup.steps.findIndex((s) => s.id === pendingSwap!.stepId) : -1;
  const swapStep = swapGroup ? swapGroup.steps[swapIndex] : null;
  const swapAlternative = swapStep?.alternatives.find((a) => a.id === pendingSwap!.alternativeId) ?? null;

  const handleDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const ids = currentGroup.steps.map((s) => s.id);
    const oldIndex = ids.indexOf(Number(active.id));
    const newIndex = ids.indexOf(Number(over.id));
    if (oldIndex < 0 || newIndex < 0) return;
    // 같은 day 내에서만 재정렬한다(Property 22).
    reorderStepsAction(itinerary.id, currentGroup.dayNumber, arrayMove(ids, oldIndex, newIndex));
  };

  const totalDistanceKm = currentGroup.steps.reduce((sum, s) => sum + (s.transportationDistance ?? 0), 0);
  const totalTransitMin = currentGroup.steps.reduce((sum, s) => sum + (s.transportationDuration ?? 0), 0);
  const dayDate = tripDayDate(itinerary.startDate, currentGroup.dayNumber);
  const dayColor = getDayColor(currentGroup.dayNumber).bg;
  const dayCost = itinerary.costSummary?.days.find((d) => d.dayNumber === currentGroup.dayNumber) ?? null;
  const accessFares = itinerary.costSummary?.accessFares?.filter((charge) => charge.dayNumber === currentGroup.dayNumber) ?? [];
  const stepTransportCost = currentGroup.steps.reduce((sum, step) =>
    sum + (step.transportationMode ? step.transportationCost ?? 0 : 0), 0);
  const accessTransportCost = accessFares.reduce((sum, charge) => sum + (charge.fare.totalWon ?? 0), 0);
  const unexplainedTransportCost = dayCost != null
    && Math.abs(dayCost.transportCost - stepTransportCost - accessTransportCost) >= 1;
  const { items: noticeItems, days: warnDays } = parseQualityNotices(qualityNotices);
  // 일차를 못 읽은 원문은 어느 날에 속하는지 모르므로 모든 Day에 보인다.
  const dayNotices = noticeItems.filter((n) => n.day === currentGroup.dayNumber || n.day == null);

  return (
    <div className={detailView ? 'contents lg:block' : 'p-4 sm:p-5'}>
      <div
        data-day-navigation={detailView ? '' : undefined}
        className={detailView ? 'sticky top-0 z-10 rounded-tl-xl border-b border-card-border bg-card-bg px-3 pt-2.5 pb-3 lg:px-4' : undefined}
      >
        <div className={detailView ? 'mb-2 flex min-w-0 items-center gap-2' : undefined}>
          <div
            ref={tabListRef}
            className={detailView
              ? 'flex min-w-0 flex-1 gap-1.5 overflow-x-auto px-0.5 py-0.5 [scrollbar-width:thin]'
              : 'mb-3.5 flex gap-2 overflow-x-auto'}
            role="tablist"
            aria-label="여행 날짜"
            style={moreTabsRight ? { maskImage: TAB_FADE, WebkitMaskImage: TAB_FADE } : undefined}
          >
            {dayGroups.map((group) => {
              const active = group.dayNumber === currentGroup.dayNumber;
              const warned = warnDays.includes(group.dayNumber);
              const date = detailView ? tripDayDate(itinerary.startDate, group.dayNumber) : null;
              return (
                <button
                  key={group.dayNumber}
                  type="button"
                  role="tab"
                  id={`${dayPanelId}-day-${group.dayNumber}`}
                  aria-controls={dayPanelId}
                  aria-selected={active}
                  aria-label={date ? `Day ${group.dayNumber} · ${date.full}` : `Day ${group.dayNumber}`}
                  tabIndex={active ? 0 : -1}
                  onClick={() => onDayChange(group.dayNumber)}
                  onKeyDown={(event) => {
                    const index = dayGroups.indexOf(group);
                    let next: DayGroup | undefined;
                    switch (event.key) {
                      case 'ArrowLeft': next = dayGroups[(index + dayGroups.length - 1) % dayGroups.length]; break;
                      case 'ArrowRight': next = dayGroups[(index + 1) % dayGroups.length]; break;
                      case 'Home': next = dayGroups[0]; break;
                      case 'End': next = dayGroups[dayGroups.length - 1]; break;
                      default: return;
                    }
                    if (!next) return;
                    event.preventDefault();
                    onDayChange(next.dayNumber);
                    tabListRef.current?.querySelector<HTMLButtonElement>(`[data-day="${next.dayNumber}"]`)?.focus();
                  }}
                  data-day={group.dayNumber}
                  className={detailView
                    ? `relative flex min-h-11 min-w-11 shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1 text-[13px] font-bold transition-colors ${
                        active ? 'bg-accent-soft text-accent-weak-fg' : 'text-text-2 hover:bg-surface-hover'
                      }`
                    : `inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-[10px] border px-3.5 py-2 text-sm font-bold transition-colors sm:px-5 ${
                        active ? 'border-transparent bg-accent text-accent-fg' : 'border-card-border bg-card-bg text-text-2 hover:bg-surface-hover'
                      }`}
                >
                  {date ? (
                    <>
                      <span className="text-[11px] font-medium leading-none">{date.weekday}</span>
                      <span className="leading-none tabular-nums">{date.short}</span>
                    </>
                  ) : `Day ${group.dayNumber}`}
                  {warned && (
                    <span
                      className={`h-[5px] w-[5px] shrink-0 rounded-full ${detailView ? 'absolute top-1.5 right-1.5 bg-warn-fg' : active ? 'bg-accent-fg/70' : 'bg-warn-fg'}`}
                      aria-label="확인할 점 있음"
                    />
                  )}
                </button>
              );
            })}
          </div>
          {viewControls}
        </div>

        {detailView && (
          <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <h2 className="text-[16px] font-bold tracking-tight text-foreground">{dayDate?.full ?? `Day ${currentGroup.dayNumber}`}</h2>
            <span className="text-xs font-medium text-muted-2">{currentGroup.dayNumber}일차 · 장소 {currentGroup.steps.length}곳</span>
          </div>
        )}

        <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-muted ${detailView ? '' : 'mb-4 text-[13px]'}`}>
          {totalDistanceKm > 0 && (
            <>
              <span className="inline-flex items-center gap-1.5">
                <ArrowLeftRight size={13} className="text-accent-weak-fg" aria-hidden="true" /> 총 이동 <span className="tabular-nums">{totalDistanceKm.toFixed(1)}km</span>
              </span>
              {totalTransitMin > 0 && (
                <>
                  <span className="h-[3px] w-[3px] rounded-full bg-muted-2" />
                  <span>이동 {formatDuration(totalTransitMin)}</span>
                </>
              )}
              {currentGroup.steps.some((step) => isEstimatedTravel(step.transportationRoute, step.travelEstimated)) && (
                <span className="text-xs font-medium text-muted-2">예상 이동 포함</span>
              )}
            </>
          )}
          {dayCost && (dayCost.transportCost > 0 || dayCost.unknownTransportLegs > 0) && (
            <span className="tabular-nums">
              {dayCost.transportCost > 0
                ? `교통비 ${itinerary.costSummary?.transportConfirmed ? '' : '약 '}${formatBudget(dayCost.transportCost)}원`
                : '교통비'}
              {dayCost.unknownTransportLegs > 0
                && `${dayCost.transportCost > 0 ? ' · ' : ' '}요금 미확인 ${dayCost.unknownTransportLegs}구간`}
            </span>
          )}
          {!detailView && dayDate && (
            <>
              {totalDistanceKm > 0 && <span className="h-[3px] w-[3px] rounded-full bg-muted-2" />}
              <span>{dayDate.short} ({dayDate.weekday})</span>
            </>
          )}
          {editMode && !readOnly && !detailView && (
            <span className="ml-auto inline-flex items-center gap-1.5 text-xs font-semibold text-accent-weak-fg">
              <GripVertical size={13} aria-hidden="true" /> 끌어서 순서 변경 · 다른 날로 옮기기 · 휴지통으로 삭제 · 숙소·공항은 자리 고정
            </span>
          )}
        </div>
      </div>

      {dayCost && (accessFares.length > 0 || unexplainedTransportCost) && (
        <div className={`space-y-1 text-xs text-muted-2 ${detailView ? 'px-3 pt-3 lg:px-4' : 'mb-3'}`}>
          {accessFares.map(({ placeId, mode, fare }, index) => (
            <p key={`${placeId}-${mode}-${index}`}>{accessFareLabel(mode, fare)}</p>
          ))}
          {unexplainedTransportCost && (
            <p>표시된 이동 구간 {formatBudget(stepTransportCost)}원 · 저장된 일자 교통비 {formatBudget(dayCost.transportCost)}원</p>
          )}
        </div>
      )}

      {dayNotices.length > 0 && (
        <div className={detailView ? `px-3 pt-3 lg:px-4 ${detailView === 'map' ? 'hidden lg:block' : ''}` : undefined}><QualityNotices items={dayNotices} /></div>
      )}

      <div
        id={dayPanelId}
        role="tabpanel"
        aria-labelledby={`${dayPanelId}-day-${currentGroup.dayNumber}`}
        className={detailView ? `px-3 py-3 lg:px-4 ${detailView === 'map' ? 'hidden lg:block' : ''}` : undefined}
      >
        {editMode && !readOnly ? (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
            accessibility={{ announcements, screenReaderInstructions: DRAG_INSTRUCTIONS }}
          >
            <SortableContext
              items={currentGroup.steps.map((s) => s.id)}
              strategy={verticalListSortingStrategy}
            >
              {currentGroup.steps.map((step) => (
                <SortableStepCard
                  key={step.id}
                  step={step}
                  compact={detailView != null}
                  disabled={isEditingSteps}
                  deletable={currentGroup.steps.length > 1}
                  onRequestDelete={() => onRequestDeleteStep?.(step)}
                  moveDays={currentGroup.steps.length > 1
                    ? dayGroups.map((g) => g.dayNumber).filter((d) => d !== currentGroup.dayNumber) : []}
                  onMove={(toDay) => moveStepAction(itinerary.id, step.id, toDay)}
                />
              ))}
            </SortableContext>
            <AddPlacePanel
              key={currentGroup.dayNumber}
              dayNumber={currentGroup.dayNumber}
              steps={currentGroup.steps}
              placeIds={itinerary.steps.flatMap((s) => (s.place ? [s.place.id] : []))}
              disabled={isEditingSteps}
              onAdd={(placeId) => addStepAction(itinerary.id, currentGroup.dayNumber, placeId)}
            />
          </DndContext>
        ) : (
        <div>
          {currentGroup.steps.map((step, idx) => {
            const isLast = idx === currentGroup.steps.length - 1;
            const next = isLast ? null : currentGroup.steps[idx + 1];
            const gap = next ? freeGapMinutes(step, next) : 0;
            return (
              <div key={step.id} className={detailView ? 'flex gap-2 border-b border-divider last:border-b-0' : 'flex gap-3.5'}>
                <div className="flex flex-col items-center">
                  <span className={detailView
                    ? `mt-2 flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold tabular-nums ${
                        step.id === selectedStepId ? 'border-transparent text-white' : 'border-card-border bg-card-bg text-muted'
                      }`
                    : 'flex size-[30px] shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-fg'}
                    style={detailView && step.id === selectedStepId ? { backgroundColor: dayColor } : undefined}
                  >
                    {idx + 1}
                  </span>
                  {/* card-border는 캔버스 위에서 거의 보이지 않아 레일이 끊겨 보이므로 번호 배지 계열을 쓴다. */}
                  {!isLast && <span className={`my-1.5 w-0.5 flex-1 rounded-full ${detailView ? 'bg-card-border' : 'bg-accent/25'}`} />}
                </div>

                <div className="min-w-0 flex-1 pb-2">
                  {idx === 0 && step.transportationMode && (
                    <TransitInfo
                      mode={step.transportationMode}
                      duration={step.transportationDuration}
                      distance={step.transportationDistance}
                      cost={step.transportationCost}
                      estimated={step.travelEstimated}
                      route={step.transportationRoute}
                      departure={isIntercityMode(step.transportationMode) ? 'intercity' : 'lodging'}
                    />
                  )}

                  <StepCard
                    step={step}
                    compact={detailView != null}
                    isSelected={step.id === selectedStepId}
                    isExpanded={expandedStepId === step.id}
                    onToggleExpand={() => toggleExpandStep(step.id)}
                    onClick={() => onStepClick(step.id)}
                    onSelectAlternative={readOnly || isSelectingAlternative ? undefined
                      : (alt) => {
                        swapStepCardRef.current = document.querySelector<HTMLElement>(`[data-step-id="${step.id}"]`);
                        setPendingSwap({ stepId: step.id, alternativeId: alt.id });
                      }}
                    readOnly={readOnly}
                  />

                  {next && (
                    <>
                      {/* surface-2는 card-bg와 거의 같아 채우면 자유시간이 스톱처럼 보이므로 점선 테두리만 둔다. */}
                      {gap >= FREE_TIME_THRESHOLD_MIN && (
                        <div className="my-2 flex items-center gap-2 rounded-[10px] border border-dashed border-card-border px-3 py-2 text-xs text-muted">
                          <Coffee size={13} aria-hidden="true" />
                          <span>자유시간 약 {formatGap(gap)}. 주변을 자유롭게 둘러보세요</span>
                        </div>
                      )}
                      {next.transportationMode && (
                        <TransitInfo
                          mode={next.transportationMode}
                          duration={next.transportationDuration}
                          distance={next.transportationDistance}
                          cost={next.transportationCost}
                          estimated={next.travelEstimated}
                          route={next.transportationRoute}
                        />
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        )}

      </div>

      {swapGroup && swapStep && swapAlternative && !readOnly && (
        <AlternativePreviewDialog
          key={`${swapStep.id}-${swapAlternative.id}`}
          itineraryId={itinerary.id}
          step={swapStep}
          alternative={swapAlternative}
          prevStep={swapGroup.steps[swapIndex - 1] ?? null}
          nextStep={swapGroup.steps[swapIndex + 1] ?? null}
          busy={isSelectingAlternative}
          onConfirm={() => handleSelectAlternative(swapStep, swapAlternative)}
          onCancel={() => setPendingSwap(null)}
          onStale={async (e) => {
            setPendingSwap(null);
            await reportAlternativeError(e, itinerary.id);
            // 다시 불러오면 대안 목록이 접혀 창을 연 카드가 사라진다.
            if (swapStepCardRef.current?.isConnected) swapStepCardRef.current.focus();
          }}
          returnFocusRef={swapStepCardRef}
        />
      )}
    </div>
  );
}
