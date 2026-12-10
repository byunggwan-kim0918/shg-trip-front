'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import { ChevronUp, Info, List, Map as MapIcon, X } from 'lucide-react';
import type { Itinerary, ItineraryStep } from '@/lib/types/itinerary';
import { normalizeText } from '@/lib/utils/text';
import type { QualityNoticeSummary } from '@/lib/utils/qualityNotices';
import { nightsLabel } from '@/lib/utils/tripStatus';
import TimelinePanel from './TimelinePanel';
import MapPanel from './MapPanel';

export type WorkspaceView = 'itinerary' | 'map';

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

const wideLayout = () => window.matchMedia('(min-width: 64rem)').matches;

interface Props {
  itinerary: Itinerary;
  selectedDay: number;
  selectedStepId: number | null;
  onDayChange: (day: number) => void;
  onSelectStep: (stepId: number) => void;
  mobileView: WorkspaceView;
  onMobileViewChange: (view: WorkspaceView) => void;
  /** 여행 정보 카드의 제목 위. */
  eyebrow?: ReactNode;
  summary?: ReactNode;
  details?: ReactNode;
  actions: ReactNode;
  readOnly?: boolean;
  editMode?: boolean;
  onRequestDeleteStep?: (step: ItineraryStep) => void;
  qualityNotices?: QualityNoticeSummary;
}

/** 일정 상세와 공유 화면이 함께 쓰는 일정·지도 작업 영역. */
export default function TripWorkspace({
  itinerary, selectedDay, selectedStepId, onDayChange, onSelectStep, mobileView, onMobileViewChange,
  eyebrow, summary, details, actions, readOnly, editMode, onRequestDeleteStep, qualityNotices,
}: Props) {
  const [tripInfoOpen, setTripInfoOpen] = useState(true);
  const tripInfoId = useId();
  const detailsTitleId = useId();
  const detailsRef = useRef<HTMLDialogElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const { destination, startDate, endDate, tags } = itinerary;
  const title = normalizeText(itinerary.title) || destination;

  function revealStep(stepId: number) {
    const timeline = timelineRef.current;
    const card = timeline?.querySelector<HTMLElement>(`[data-step-id="${stepId}"]`);
    if (!card) return;
    const dayHeader = timeline?.querySelector<HTMLElement>('[data-day-navigation]');
    card.style.scrollMarginTop = `${(dayHeader?.offsetHeight ?? 0) + 8}px`;
    card.scrollIntoView({ block: 'nearest' });
  }

  function selectMarker(stepId: number) {
    onSelectStep(stepId);
    if (wideLayout()) revealStep(stepId);
  }

  function changeMobileView(view: WorkspaceView) {
    if (view === mobileView) return;
    onMobileViewChange(view);
    if (view === 'itinerary' && selectedStepId != null) {
      requestAnimationFrame(() => revealStep(selectedStepId));
    }
  }

  return (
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
          {tripInfoOpen && eyebrow}
          <h1 className={tripInfoOpen
            ? 'pr-9 text-[21px] font-extrabold leading-tight tracking-[-0.035em] break-words text-foreground max-[374px]:col-start-1 max-[374px]:row-start-1 max-[374px]:pr-0 lg:text-[23px]'
            : 'sr-only'}>
            {title}
          </h1>
          <div
            id={tripInfoId}
            hidden={!tripInfoOpen}
            className="mt-1.5 max-[374px]:col-span-full max-[374px]:row-start-2 max-[374px]:mt-0"
          >
            <p className="text-xs font-medium tabular-nums text-muted">
              {formatTripPeriod(startDate, endDate)} · {nightsLabel(startDate, endDate)}
            </p>
            {summary}
            {(details || tags?.length > 0) && (
              <button type="button" onClick={() => detailsRef.current?.showModal()}
                className="mt-1 inline-flex min-h-8 items-center text-xs font-semibold text-accent-weak-fg hover:underline pointer-coarse:min-h-11">
                여행 상세 정보
              </button>
            )}
          </div>
        </div>

        <div data-trip-actions className="relative z-10 flex shrink-0 items-center gap-1 max-[374px]:col-start-3 max-[374px]:row-start-1 lg:pointer-events-auto lg:rounded-[10px] lg:border lg:border-card-border lg:bg-card-bg lg:p-1 lg:shadow-sm">
          {actions}
        </div>
      </header>
      {(details || tags?.length > 0) && (
        <dialog ref={detailsRef} aria-labelledby={detailsTitleId}
          className="m-auto max-h-[calc(100dvh-2rem)] w-[min(calc(100%_-_2rem),32rem)] rounded-xl border border-card-border bg-card-bg p-4 text-foreground backdrop:bg-black/50 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 id={detailsTitleId} className="text-base font-bold">여행 상세 정보</h2>
            <button type="button" aria-label="여행 상세 정보 닫기" onClick={() => detailsRef.current?.close()}
              className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-hover pointer-coarse:size-11">
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          {details}
          {tags?.length > 0 && (
            <section aria-label="여행 태그" className="mt-3 space-y-2 text-xs text-muted">
              <p className="font-semibold">여행 태그</p>
              <ul className="flex flex-wrap gap-1.5">
                {tags.map((tag, index) => (
                  <li key={`${tag}-${index}`} className="max-w-full break-words rounded-md bg-surface-3 px-2 py-1">{tag}</li>
                ))}
              </ul>
            </section>
          )}
        </dialog>
      )}
      <div
        ref={timelineRef}
        role="region"
        aria-label="여행 일정"
        tabIndex={0}
        className="contents lg:col-start-1 lg:row-start-1 lg:block lg:min-w-0 lg:overflow-y-auto lg:overscroll-y-contain lg:[scrollbar-width:thin] lg:[scrollbar-color:color-mix(in_srgb,var(--muted-2)_45%,transparent)_transparent]"
      >
        <TimelinePanel
          itinerary={itinerary}
          selectedDay={selectedDay}
          selectedStepId={selectedStepId}
          onDayChange={(day) => {
            onDayChange(day);
            if (wideLayout() && timelineRef.current) timelineRef.current.scrollTop = 0;
          }}
          onStepClick={onSelectStep}
          editMode={editMode}
          readOnly={readOnly}
          onRequestDeleteStep={onRequestDeleteStep}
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
            steps={itinerary.steps}
            itineraryId={itinerary.id}
            selectedDay={selectedDay}
            selectedStepId={selectedStepId}
            onMarkerClick={selectMarker}
          />
        </div>
      </section>
    </div>
  );
}
