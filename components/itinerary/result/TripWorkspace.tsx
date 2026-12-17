'use client';

import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { CalendarDays, ChevronDown, ChevronUp, List, Map as MapIcon, X } from 'lucide-react';
import type { Itinerary, ItineraryStep } from '@/lib/types/itinerary';
import { normalizeText } from '@/lib/utils/text';
import type { QualityNoticeSummary } from '@/lib/utils/qualityNotices';
import { nightsLabel } from '@/lib/utils/tripStatus';
import DestinationThumbnail from '@/components/common/DestinationThumbnail';
import { useItineraryStore } from '@/lib/stores/useItineraryStore';
import PaneDivider from './PaneDivider';
import { TripHomeLink, TripSwitcher } from './TripNavigation';
import styles from './workspace.module.css';
import TimelinePanel from './TimelinePanel';
import MapPanel from './MapPanel';
import { desktopMap } from './warmMap';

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

const wideLayout = () => window.matchMedia(desktopMap).matches;
function subscribeLayout(notify: () => void) {
  const media = window.matchMedia(desktopMap);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
}

interface Props {
  itinerary: Itinerary;
  initialInfoOpen?: boolean;
  selectedDay: number;
  selectedStepId: number | null;
  onDayChange: (day: number) => void;
  onSelectStep: (stepId: number) => void;
  mobileView: WorkspaceView;
  onMobileViewChange: (view: WorkspaceView) => void;
  navigation?: { busy: boolean };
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
  itinerary, initialInfoOpen = false, selectedDay, selectedStepId, onDayChange, onSelectStep, mobileView, onMobileViewChange,
  navigation, summary, details, actions, readOnly, editMode, onRequestDeleteStep, qualityNotices,
}: Props) {
  const [tripInfoOpen, setTripInfoOpen] = useState(initialInfoOpen);
  const desktop = useSyncExternalStore(subscribeLayout, wideLayout, () => false);
  const timelineId = useId();
  const tripInfoId = useId();
  const tripLabelId = useId();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const detailsTitleId = useId();
  const detailsRef = useRef<HTMLDialogElement>(null);
  const infoToggleRef = useRef<HTMLButtonElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const mapPaneRef = useRef<HTMLElement>(null);

  // 짧은 화면에서 지도 아래의 장소 정보가 잘리지 않도록, 전환하거나 회전할 때만 맞춘다.
  useEffect(() => {
    if (mobileView !== 'map') return;
    function revealMap() {
      if (!wideLayout()) mapPaneRef.current?.scrollIntoView({ block: 'nearest' });
    }
    revealMap();
    window.addEventListener('resize', revealMap);
    return () => window.removeEventListener('resize', revealMap);
  }, [mobileView, selectedDay]);

  const { destination, startDate, endDate, tags } = itinerary;
  const city = normalizeText(destination) || '여행지 미정';
  const title = normalizeText(itinerary.title) || city;
  const duration = nightsLabel(startDate, endDate);
  const hasDetails = Boolean(details || tags?.length);
  const compactLabel = (
    <>
      <span className={styles.compactLabel}>
        <span className={styles.city}>{city}</span>
        <span className="shrink-0 whitespace-nowrap font-medium text-muted">· {duration}</span>
      </span>
      <ChevronDown size={15} className="shrink-0" aria-hidden />
    </>
  );
  const photo = (
    <div className={styles.print}>
      <DestinationThumbnail key={itinerary.id} city={destination} trip={itinerary} />
    </div>
  );

  function openDetails() {
    setDetailsOpen(true);
    detailsRef.current?.showModal();
  }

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
    if (wideLayout()) requestAnimationFrame(() => revealStep(stepId));
  }

  function showAlternatives(stepId: number) {
    const { expandedStepId, toggleExpandStep } = useItineraryStore.getState();
    if (expandedStepId !== stepId) toggleExpandStep(stepId);
    if (!wideLayout()) onMobileViewChange('itinerary');
    requestAnimationFrame(() => {
      revealStep(stepId);
      timelineRef.current?.querySelector<HTMLButtonElement>(
        `[data-step-id="${stepId}"] [aria-haspopup="dialog"]`,
      )?.focus({ preventScroll: true });
    });
  }

  function changeMobileView(view: WorkspaceView) {
    if (view === mobileView) return;
    if (view === 'map') setTripInfoOpen(false);
    onMobileViewChange(view);
    if (view === 'itinerary') {
      if (selectedStepId != null) requestAnimationFrame(() => revealStep(selectedStepId));
      else timelineRef.current?.closest('main')?.scrollTo({ top: 0 });
    }
  }

  return (
    <div data-trip-workspace className={`${styles.workspace} relative flex min-w-0 flex-1 flex-col bg-card-bg lg:isolate lg:grid lg:min-h-72 lg:grid-rows-[minmax(0,1fr)]`}>
      <div className={styles.tools} data-view={mobileView}>
        <span hidden id={tripLabelId}>{city} · {duration}</span>
        <div className={styles.dock} data-trip-dock onKeyDown={(event) => {
          if (event.key === 'Escape' && tripInfoOpen && wideLayout()) {
            setTripInfoOpen(false);
            infoToggleRef.current?.focus();
          }
        }}>
          {navigation && (
            <TripSwitcher busy={navigation.busy} onDetails={openDetails}>{compactLabel}</TripSwitcher>
          )}
          <button type="button" ref={infoToggleRef} aria-expanded={tripInfoOpen} aria-controls={tripInfoId}
            aria-label={tripInfoOpen ? '여행 정보 접기' : '여행 정보 펼치기'}
            aria-describedby={tripLabelId} className={styles.fold} onClick={() => setTripInfoOpen(open => !open)}>
            {compactLabel}
          </button>
          <div data-trip-info className={styles.identity} data-open={tripInfoOpen}>
            {tripInfoOpen && photo}
            <div className={styles.title}>
              {tripInfoOpen && (
                <button type="button" aria-label="여행 정보 접기" aria-expanded="true" aria-controls={tripInfoId}
                  className="float-right -mt-2 -mr-2 ml-1 grid size-11 place-content-center rounded-lg text-muted hover:bg-surface-hover lg:hidden"
                  onClick={() => setTripInfoOpen(false)}>
                  <ChevronUp size={18} aria-hidden />
                </button>
              )}
              <h1 className={tripInfoOpen ? '' : 'sr-only'}>{title}</h1>
            </div>
            <div id={tripInfoId} hidden={!tripInfoOpen} className={styles.meta}>
              <p className="flex items-center gap-1.5 tabular-nums">
                <CalendarDays size={14} aria-hidden />
                {formatTripPeriod(startDate, endDate)} · {duration}
              </p>
              {summary}
              {hasDetails && (
                <button type="button" onClick={openDetails}
                  className="inline-flex min-h-8 items-center font-semibold text-accent hover:underline pointer-coarse:min-h-11">
                  여행 상세 정보
                </button>
              )}
            </div>
          </div>
          {!navigation && (
            <button type="button" aria-label="여행 정보" aria-describedby={tripLabelId}
              onClick={openDetails} aria-haspopup="dialog"
              className={styles.mobileInfo}>
              {compactLabel}
            </button>
          )}
          <div data-trip-actions className={styles.actions}>
            {actions}
          </div>
        </div>
      </div>
      <dialog ref={detailsRef} onClose={() => setDetailsOpen(false)} aria-labelledby={detailsTitleId}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(calc(100%_-_2rem),32rem)] rounded-2xl bg-card-bg p-4 text-foreground backdrop:bg-black/50 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 id={detailsTitleId} className="text-base font-bold">여행 상세 정보</h2>
          <button type="button" aria-label="여행 상세 정보 닫기" onClick={() => detailsRef.current?.close()}
            className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-hover pointer-coarse:size-11">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        {detailsOpen && (
          <div className="mb-4 flex items-start gap-4 text-[13px] leading-relaxed text-muted">
            {photo}
            <div className="min-w-0">
              <p className="mb-1 text-base font-semibold text-foreground [overflow-wrap:anywhere]">{title}</p>
              <p>{formatTripPeriod(startDate, endDate)} · {duration}</p>
              {summary}
            </div>
          </div>
        )}
        {details}
        {tags?.length > 0 && (
          <section aria-label="여행 태그" className="mt-3 space-y-2 text-xs text-muted">
            <p className="font-semibold">관심 태그</p>
            <p>여행을 찾을 때 쓰는 태그예요. 방문 장소는 일차별 일정에서 확인하세요.</p>
            <ul className="flex flex-wrap gap-1.5">
              {tags.map((tag, index) => (
                <li key={`${tag}-${index}`} className="max-w-full break-words rounded-md bg-surface-3 px-2 py-1">{tag}</li>
              ))}
            </ul>
          </section>
        )}
      </dialog>
      <div
        id={timelineId}
        ref={timelineRef}
        role="region"
        aria-label="여행 일정"
        tabIndex={0}
        className="contents lg:col-start-1 lg:row-start-1 lg:block lg:min-w-0 lg:overflow-y-auto lg:overscroll-y-contain lg:[container-type:inline-size] lg:[scrollbar-width:thin] lg:[scrollbar-color:color-mix(in_srgb,var(--muted-2)_45%,transparent)_transparent]"
      >
        <TimelinePanel
          homeLink={navigation && <TripHomeLink busy={navigation.busy} />}
          itinerary={itinerary}
          selectedDay={selectedDay}
          selectedStepId={selectedStepId}
          onDayChange={(day) => {
            onDayChange(day);
            const timeline = timelineRef.current;
            if (!timeline) return;
            const scrollArea = wideLayout() ? timeline : timeline.closest('main');
            if (scrollArea && (wideLayout() || mobileView === 'itinerary')) scrollArea.scrollTop = 0;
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
      <PaneDivider controls={timelineId} />
      {/* WebGL이 0×0으로 초기화되거나 리사이즈되지 않게 접힌 지도도 레이아웃 크기를 유지한다. */}
      <section
        ref={mapPaneRef}
        aria-label="여행 지도"
        className={`${styles.mapPane} min-w-0 flex-1 overflow-hidden lg:visible lg:relative lg:col-start-2 lg:row-start-1 lg:h-full lg:min-h-0  ${mobileView === 'map' ? 'relative' : 'invisible absolute inset-x-0 top-0 h-72'}`}
      >
        <div className="absolute inset-0">
          <MapPanel
            showBackground={desktop || mobileView === 'map'}
            steps={itinerary.steps}
            itineraryId={itinerary.id}
            selectedDay={selectedDay}
            selectedStepId={selectedStepId}
            onMarkerClick={selectMarker}
            readOnly={readOnly}
            onShowAlternatives={readOnly || editMode ? undefined : showAlternatives}
          />
        </div>
      </section>
    </div>
  );
}
