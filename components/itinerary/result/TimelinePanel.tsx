'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import TabUnderline from '@/components/common/TabUnderline';
import { resolveParticles } from '@/lib/utils/text';
import { ChevronDown, Coffee, Route, GripVertical } from 'lucide-react';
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
import { formatBudget, formatDuration, isIntercityMode, toMinutes } from '@/lib/utils/format';
import { displayName } from '@/lib/utils/placeName';
import { getDayColor } from '@/lib/constants/dayColors';
import type { ParsedNotice, QualityNoticeSummary } from '@/lib/utils/qualityNotices';
import StepCard from './StepCard';
import styles from './timeline.module.css';
import SortableStepCard from './SortableStepCard';
import AddPlacePanel from './AddPlacePanel';
import TransitInfo from './TransitInfo';
import { accessFareLabel, isApproximateLeg } from '@/lib/itinerary/factLabels';
import QualityNotices from './QualityNotices';
import AlternativePreviewDialog from './AlternativePreviewDialog';

const FREE_TIME_THRESHOLD_MIN = 90;
function FreeTime({ step, next }: { step: ItineraryStep; next?: ItineraryStep }) {
  const gap = next ? freeGapMinutes(step, next) : 0;
  if (gap < FREE_TIME_THRESHOLD_MIN) return null;
  return (
    <div className="my-2 flex items-center gap-2 rounded-[10px] border border-dashed border-card-border px-3 py-2 text-xs text-muted">
      <Coffee size={13} aria-hidden="true" />
      <span>다음 일정까지 여유 시간 약 {formatGap(gap)}</span>
    </div>
  );
}

const SHORT_DAY_MAX_STOPS = 3;
const TAB_FADE_WIDTH = 24;

const DRAG_INSTRUCTIONS: ScreenReaderInstructions = {
  draggable: '스페이스나 엔터로 집고, 위아래 화살표로 옮긴 뒤 다시 스페이스나 엔터로 놓아요. Esc를 누르면 취소돼요.',
};
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

interface TimelinePanelProps {
  itinerary: Itinerary;
  selectedDay: number;  // dayNumber (1-indexed)
  selectedStepId?: number | null;
  detailView?: 'itinerary' | 'map';
  homeLink?: ReactNode;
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
  qualityNotices?: QualityNoticeSummary;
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
  homeLink,
  viewControls,
  onDayChange,
  onStepClick,
  editMode = false,
  onRequestDeleteStep,
  readOnly = false,
  qualityNotices,
}: TimelinePanelProps) {
  // alternativeError는 ResultLayout의 Toast에서 표시하므로 여기선 구독하지 않는다.
  const { expandedStepId, toggleExpandStep, selectAlternativeStep, isSelectingAlternative,
    clearAlternativeError, reportAlternativeError, reorderStepsAction, addStepAction, moveStepAction,
    isEditingSteps, savedEdit, undoStepEdit } = useItineraryStore();
  const [pendingSwap, setPendingSwap] = useState<{ stepId: number; alternativeId: number } | null>(null);
  const swapStepCardRef = useRef<HTMLElement | null>(null);
  const dayPanelId = useId();
  const [expandedNotes, setExpandedNotes] = useState<string | null>(null);
  function selectDay(day: number) {
    setExpandedNotes(null);
    onDayChange(day);
  }
  const dayGroups: DayGroup[] = groupStepsByDay(itinerary.steps);
  const currentGroup = dayGroups.find((g) => g.dayNumber === selectedDay) ?? dayGroups[0];

  const editTarget = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!editMode || !savedEdit?.focusId) return;
    const frame = requestAnimationFrame(() => {
      editTarget.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [savedEdit, editMode]);

  // 모바일은 본문, 데스크톱은 일정표가 스크롤된다. 탭 바로 앞의 기준점으로 두 경우를 함께 감지한다.
  const navigationStart = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const start = navigationStart.current;
    if (!start) return;
    const observer = new IntersectionObserver(([entry]) => {
      start.toggleAttribute('data-past', !entry.isIntersecting);
    });
    observer.observe(start);
    return () => observer.disconnect();
  }, [detailView, dayGroups.length]);

  // 6px 이동해야 드래그를 시작해 카드 클릭·스크롤과 구분한다.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // 탭이 화면 밖으로 넘치면 잘린 끝만 보여서 뒤에 날이 더 있다는 걸 알 수 없다.
  const tabListRef = useRef<HTMLDivElement>(null);
  const [tabMask, setTabMask] = useState<string>();
  useEffect(() => {
    const tabs = tabListRef.current;
    if (!tabs) return;
    const updateFade = () => {
      const left = tabs.scrollLeft > 1;
      const right = tabs.scrollLeft + tabs.clientWidth < tabs.scrollWidth - 1;
      const start = left ? `transparent, black ${TAB_FADE_WIDTH}px` : 'black';
      const end = right ? `black calc(100% - ${TAB_FADE_WIDTH}px), transparent` : 'black';
      setTabMask(left || right ? `linear-gradient(to right, ${start}, ${end})` : undefined);
    };
    // 일정표 너비나 글꼴이 바뀌어도 선택한 날은 보이게 한다. 손으로 넘길 때는 위치를 고정하지 않는다.
    const revealSelected = () => {
      const selected = tabs.querySelector<HTMLElement>('[aria-selected="true"]');
      if (selected) {
        const box = selected.getBoundingClientRect();
        const viewport = tabs.getBoundingClientRect();
        if (box.left < viewport.left + TAB_FADE_WIDTH || box.right > viewport.right - TAB_FADE_WIDTH) {
          tabs.scrollLeft += box.left - viewport.left - (viewport.width - box.width) / 2;
        }
      }
      updateFade();
    };
    tabs.addEventListener('scroll', updateFade, { passive: true });
    const observer = new ResizeObserver(revealSelected);
    observer.observe(tabs);
    for (const tab of tabs.children) observer.observe(tab);
    return () => {
      tabs.removeEventListener('scroll', updateFade);
      observer.disconnect();
    };
  }, [selectedDay, dayGroups.length]);

  if (!currentGroup) return detailView
    ? <div className="flex items-center gap-2 px-4 py-6 text-sm text-muted">{homeLink}이 일정에 방문할 장소가 없어요.</div>
    : null;

  // 기본 안내는 영어이고 내부 id를 읽는다.
  const placeName = (id: string | number) => {
    const place = currentGroup.steps.find((s) => s.id === Number(id))?.place;
    return place ? displayName(place) : '장소';
  };
  const positionOf = (id: string | number) => currentGroup.steps.findIndex((s) => s.id === Number(id)) + 1;
  const announcements: Announcements = {
    onDragStart: ({ active }) => resolveParticles(`${placeName(active.id)}을(를) 집었어요. 지금 ${positionOf(active.id)}번째예요.`),
    onDragOver: ({ active, over }) =>
      over ? resolveParticles(`${placeName(active.id)}이(가) ${positionOf(over.id)}번째 자리 위에 있어요.`) : undefined,
    onDragEnd: ({ active, over }) =>
      over ? resolveParticles(`${placeName(active.id)}을(를) ${positionOf(over.id)}번째로 옮겼어요.`) : resolveParticles(`${placeName(active.id)}을(를) 놓았어요.`),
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

  const firstRoute = currentGroup.steps[0]?.transportationRoute;
  const departurePlace = firstRoute?.fromPlaceId == null ? null
    : itinerary.steps.find(s => s.place?.id === firstRoute.fromPlaceId)?.place;
  const origin = departurePlace ? displayName(departurePlace) : firstRoute?.legs[0]?.from?.trim();
  const totalDistanceKm = currentGroup.steps.reduce((sum, s) => sum + (s.transportationDistance ?? 0), 0);
  const dayDate = tripDayDate(itinerary.startDate, currentGroup.dayNumber);
  const dayColor = getDayColor(currentGroup.dayNumber).bg;
  const dayCost = itinerary.costSummary?.days.find((d) => d.dayNumber === currentGroup.dayNumber) ?? null;
  const accessFares = itinerary.costSummary?.accessFares?.filter((charge) => charge.dayNumber === currentGroup.dayNumber) ?? [];
  const accessFareLines = accessFares.flatMap(({ placeId, mode, fare }) => {
    const text = accessFareLabel(mode, fare);
    return text ? [{ key: `${placeId}-${mode}`, text }] : [];
  });
  const transitLegs = currentGroup.steps.flatMap((step) => {
    if (step.transportationDuration == null) return [];
    const approximate = isApproximateLeg(step.transportationMode, step.transportationRoute, step.travelEstimated);
    return [{ approximate, minutes: step.transportationDuration }];
  });
  const transitEstimated = transitLegs.some((leg) => leg.approximate);
  const totalTransitMin = transitLegs.reduce((sum, leg) => sum + leg.minutes, 0);
  const warnDays = qualityNotices?.attentionDays ?? [];
  const forDay = (item: ParsedNotice) => item.day == null || item.day === currentGroup.dayNumber;
  const important = qualityNotices?.important.filter(forDay) ?? [];
  const extra = qualityNotices?.extra.filter(forDay) ?? [];
  const notesId = dayPanelId + '-notes-' + itinerary.id + '-' + currentGroup.dayNumber;
  const notesOpen = expandedNotes === notesId;

  return (
    <div className={detailView ? 'contents lg:block' : 'p-4 sm:p-5'}>
      {detailView && <div ref={navigationStart} aria-hidden className="pointer-events-none -mb-px h-px shrink-0" />}
      <div
        data-day-navigation={detailView ? '' : undefined}
        className={detailView ? styles.navigation : undefined}
      >
        <div className={detailView ? styles.tabs : undefined}>
          {homeLink}
          <div
            ref={tabListRef}
            className={detailView
              ? 'flex min-w-0 flex-1 gap-4 overflow-x-auto px-0.5 py-0.5 [scrollbar-width:thin] lg:gap-6'
              : 'mb-3.5 flex gap-2 overflow-x-auto'}
            role="tablist"
            aria-label="여행 날짜"
            style={{ maskImage: tabMask, WebkitMaskImage: tabMask }}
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
                  aria-label={[`${group.dayNumber}일차`, date?.full, warned && '확인할 점 있음'].filter(Boolean).join(' · ')}
                  title={warned ? '확인할 점 있음' : undefined}
                  tabIndex={active ? 0 : -1}
                  onClick={() => selectDay(group.dayNumber)}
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
                    selectDay(next.dayNumber);
                    tabListRef.current?.querySelector<HTMLButtonElement>(`[data-day="${next.dayNumber}"]`)?.focus();
                  }}
                  data-day={group.dayNumber}
                  className={detailView
                    ? 'relative flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-md pb-1 text-[15px] text-muted hover:text-foreground aria-selected:text-accent'
                    : `inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-[10px] border px-3.5 py-2 text-sm font-bold transition-colors sm:px-5 ${
                        active ? 'border-transparent bg-accent text-accent-fg' : 'border-card-border bg-card-bg text-text-2 hover:bg-surface-hover'
                      }`}
                >
                  {date ? (
                    <>
                      <span className="font-semibold">{group.dayNumber}일차</span>
                      <span className="text-xs font-medium tabular-nums max-[480px]:hidden">{date.short} ({date.weekday})</span>
                      {active && <TabUnderline />}
                    </>
                  ) : `${group.dayNumber}일차`}
                  {warned && !active && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-accent" />}
                </button>
              );
            })}
          </div>
          {viewControls}
        </div>

        <div className={detailView
          ? styles.summary
          : 'mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-semibold text-muted'}>
          {detailView && (
            <>
              <h2 className="whitespace-nowrap font-semibold text-foreground min-[481px]:sr-only">
                {dayDate ? dayDate.short + ' (' + dayDate.weekday + ')' : currentGroup.dayNumber + '일차'}
              </h2>
              <span className="inline-flex items-center gap-1.5">
                <Route size={15} className="text-accent max-[360px]:hidden" aria-hidden />{currentGroup.steps.length}곳
              </span>
            </>
          )}
          {totalDistanceKm > 0 && <span className="tabular-nums">총 {totalDistanceKm.toFixed(1)}km</span>}
          {totalTransitMin > 0 && <span>이동 {transitEstimated && '약 '}{formatDuration(totalTransitMin)}</span>}
          {dayCost && dayCost.transportCost > 0 && (
            <span className="tabular-nums">
              {/* 요금을 모르는 구간이 있으면 합계는 하한이다. */}
              교통비 {!itinerary.costSummary?.transportConfirmed && dayCost.unknownTransportLegs === 0 && '약 '}{formatBudget(dayCost.transportCost)}원
              {dayCost.unknownTransportLegs > 0 && ' 이상'}
            </span>
          )}
          {!detailView && dayDate && (
            <>
              {totalDistanceKm > 0 && <span className="h-[3px] w-[3px] rounded-full bg-muted-2" />}
              <span>{dayDate.short} ({dayDate.weekday})</span>
            </>
          )}
          {extra.length > 0 && (
            <button type="button" data-trip-notes aria-expanded={notesOpen} aria-controls={notesId}
              className={`ml-auto ${styles.disclosure}`}
              onClick={() => setExpandedNotes(notesOpen ? null : notesId)}>
              참고 {extra.length}개
              <ChevronDown aria-hidden size={14} className={notesOpen ? 'rotate-180' : undefined} />
            </button>
          )}
          {editMode && !readOnly && !detailView && (
            <span className="ml-auto inline-flex items-center gap-1.5 text-xs font-semibold text-accent-weak-fg">
              <GripVertical size={13} aria-hidden="true" /> 끌어서 순서 변경 · 다른 날로 옮기기 · 휴지통으로 삭제 · 숙소·공항은 자리 고정
            </span>
          )}
        </div>
        {extra.length > 0 && (
          <aside id={notesId} data-trip-notes aria-label="일정 참고 사항" hidden={!notesOpen}
            className="max-h-[28svh] min-w-0 basis-full space-y-2 overflow-y-auto pb-2">
            <QualityNotices items={extra} />
          </aside>
        )}
        {(editMode || savedEdit) && !readOnly && detailView && (
          <div className="flex min-h-10 min-w-0 basis-full items-center justify-between gap-2 text-[13px] text-muted">
            <span role="status" className="min-w-0 [overflow-wrap:anywhere]">
              {isEditingSteps ? '일정 저장 중…' : savedEdit?.message ?? '변경할 때마다 자동으로 저장돼요.'}
            </span>
            {savedEdit?.undo && (
              <button type="button" onClick={undoStepEdit} disabled={isEditingSteps}
                className="min-h-10 shrink-0 font-semibold text-accent hover:underline disabled:opacity-50 pointer-coarse:min-h-11">
                되돌리기
              </button>
            )}
          </div>
        )}
      </div>

      {!readOnly && detailView && !!savedEdit?.changes?.length && (
        <details key={savedEdit.message} className="mx-4 mt-1 text-xs leading-relaxed text-muted [overflow-wrap:anywhere]">
          <summary className="min-h-10 cursor-pointer py-2.5 font-semibold text-accent">최근 변경 내역 {savedEdit.changes.length}건</summary>
          <ul className="space-y-1 pb-2 tabular-nums">
            {savedEdit.changes.map((change, i) => <li key={i}>{change}</li>)}
          </ul>
        </details>
      )}

      {accessFareLines.length > 0 && (
        <div data-trip-meta="" className={`space-y-1 text-xs text-muted-2 ${detailView ? 'px-3 pt-3 lg:px-4' : 'mb-3'}`}>
          {accessFareLines.map(({ key, text }, index) => <p key={`${key}-${index}`}>{text}</p>)}
        </div>
      )}

      {important.length > 0 && (
        <aside data-trip-notes data-trip-meta="" aria-label="확인이 필요한 일정"
          className={detailView ? 'w-full space-y-2 pt-2 lg:px-[4%]' : 'mb-4 space-y-2'}>
          <QualityNotices items={important} />
        </aside>
      )}

      <div
        id={dayPanelId}
        role="tabpanel"
        aria-labelledby={`${dayPanelId}-day-${currentGroup.dayNumber}`}
        className={detailView ? `[container-type:inline-size] px-3 pt-3 pb-2 lg:px-[4%] ${detailView === 'map' ? 'hidden lg:block' : ''}` : undefined}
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
              {currentGroup.steps.map((step, index) => (
                <div key={step.id} ref={step.id === savedEdit?.focusId ? editTarget : null}
                  className="scroll-mt-48 scroll-mb-4 rounded-lg data-[changed=true]:bg-accent-soft"
                  data-changed={step.id === savedEdit?.focusId}>
                  {step.transportationMode && (
                    <div className="pl-7">
                      <TransitInfo
                        origin={index === 0 ? origin : undefined}
                        mode={step.transportationMode}
                        duration={step.transportationDuration}
                        distance={step.transportationDistance}
                        cost={step.transportationCost}
                        estimated={step.travelEstimated}
                        route={step.transportationRoute}
                        intercity={isIntercityMode(step.transportationMode)}
                      />
                    </div>
                  )}
                  <SortableStepCard
                    step={step}
                    compact={detailView != null}
                    changed={step.id === savedEdit?.focusId}
                    disabled={isEditingSteps}
                    deletable={currentGroup.steps.length > 1}
                    onRequestDelete={() => onRequestDeleteStep?.(step)}
                    moveDays={currentGroup.steps.length > 1
                      ? dayGroups.map((g) => g.dayNumber).filter((d) => d !== currentGroup.dayNumber) : []}
                    onMove={(toDay) => moveStepAction(itinerary.id, step.id, toDay)}
                  />
                  <FreeTime step={step} next={currentGroup.steps[index + 1]} />
                </div>
              ))}
            </SortableContext>
            <AddPlacePanel
              key={`${itinerary.id}-${currentGroup.dayNumber}`}
              dayNumber={currentGroup.dayNumber}
              steps={currentGroup.steps}
              placeIds={itinerary.steps.flatMap((s) => (s.place ? [s.place.id] : []))}
              disabled={isEditingSteps}
              onAdd={(placeId) => addStepAction(itinerary.id, currentGroup.dayNumber, placeId)}
            />
          </DndContext>
        ) : (
        <div className={detailView && currentGroup.steps.length <= SHORT_DAY_MAX_STOPS ? styles.shortDay : undefined}>
          {currentGroup.steps.map((step, idx) => {
            const isLast = idx === currentGroup.steps.length - 1;
            const next = isLast ? null : currentGroup.steps[idx + 1];
            return (
              <div key={step.id}>
                {idx === 0 && step.transportationMode && (
                  <div className={detailView ? styles.stop : undefined}>
                    <TransitInfo
                      onRail={!!detailView}
                      origin={origin}
                      mode={step.transportationMode}
                      duration={step.transportationDuration}
                      distance={step.transportationDistance}
                      cost={step.transportationCost}
                      estimated={step.travelEstimated}
                      route={step.transportationRoute}
                      intercity={isIntercityMode(step.transportationMode)}
                    />
                  </div>
                )}
              <div className={detailView ? styles.stop : 'flex gap-3.5'}>
                <div className="flex flex-col items-center">
                  <span className={detailView
                    ? 'mt-2 flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold text-white tabular-nums'
                    : 'flex size-[30px] shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-fg'}
                    style={detailView ? { backgroundColor: dayColor, boxShadow: step.id === selectedStepId ? '0 0 0 4px var(--accent-soft)' : undefined } : undefined}
                  >
                    {idx + 1}
                  </span>
                  {!isLast && <span className={detailView ? styles.line : 'mt-1 -mb-1.5 w-0.5 flex-1 rounded-full bg-accent/25'} />}
                </div>

                <div className={detailView ? 'min-w-0 flex-1 pb-1' : 'min-w-0 flex-1 pb-2'}>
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
                      <FreeTime step={step} next={next} />
                      {next.transportationMode && (
                        <TransitInfo
                          onRail={!!detailView}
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
