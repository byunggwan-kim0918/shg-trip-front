'use client';

import { useEffect, useCallback, useState, useMemo, useRef, Fragment } from 'react';
import Image from 'next/image';
import { Scan, Star } from 'lucide-react';
import L from 'leaflet';
import { MapContainer, Marker, Polyline, Popup, Tooltip, ZoomControl, useMap, useMapEvent } from 'react-leaflet';
import { isApproximateLeg } from '@/lib/itinerary/factLabels';
import { roadPath, transitPaths } from '@/lib/itinerary/roadPath';
import { formatDuration } from '@/lib/utils/format';
import { placeCategoryLabel } from '@/lib/utils/placeCategory';
import MapBase, { ResizeSync, TILE_MAX_ZOOM } from '@/components/common/MapBase';
import type { ItineraryStep, Place } from '@/lib/types/itinerary';
import { proxyImageUrl } from '@/lib/utils/imageUrl';
import { displayName, originalName, originalNameLang } from '@/lib/utils/placeName';
import { getDayColor } from '@/lib/constants/dayColors';
import MapStopDetail from './MapStopDetail';
import RouteLabels from './RouteLabels';
import styles from './workspace.module.css';
import PlaceFallbackArt from '@/components/common/PlaceFallbackArt';
import ImageCredit from '@/components/common/ImageCredit';

/** `className`을 주면 Leaflet 기본 `leaflet-div-icon`(흰 사각형 + 그림자)을 대체하므로 리셋 CSS가 필요 없다. */
function stepIcon(fill: string, stroke: string, label: string, selected: boolean): L.DivIcon {
  const size = selected ? 38 : 31;
  return L.divIcon({
    className: 'shg-step-marker',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
    html:
      `<div style="width:${size}px;height:${size}px;border-radius:9999px;` +
      `background:${fill};border:2px solid ${stroke};box-sizing:border-box;box-shadow:0 2px 6px color-mix(in srgb,var(--print-ink) 25%,transparent);` +
      `display:flex;align-items:center;justify-content:center;` +
      `color:#fff;font-size:${selected ? 13 : 12}px;font-weight:700;` +
      `line-height:1;font-variant-numeric:tabular-nums;">${label}</div>`,
  });
}

function arrowIcon(fill: string, stroke: string, angle: number): L.DivIcon {
  return L.divIcon({
    className: 'shg-route-arrow',
    iconSize: [16, 16],
    iconAnchor: [8, 8],
    html:
      `<svg width="16" height="16" viewBox="0 0 16 16" style="transform:rotate(${angle.toFixed(1)}deg)">` +
      `<path d="M8 1.5 L13.2 13.5 L8 10.6 L2.8 13.5 Z" fill="${fill}" stroke="${stroke}" ` +
      `stroke-width="1.2" stroke-linejoin="round"/></svg>`,
  });
}

function PopupPhoto({ place }: { place: Place }) {
  const [failed, setFailed] = useState(false);
  const url = proxyImageUrl(place.imageUrl);
  if (!url || failed) {
    return <PlaceFallbackArt category={place.category} className="float-right ml-2 mt-5 size-12 rounded-lg" />;
  }

  return (
    <div className="relative mb-2 h-24 w-full overflow-hidden rounded-lg bg-surface-3">
      <Image fill unoptimized src={url} decoding="async" referrerPolicy="no-referrer" alt={displayName(place)}
        className={place.imageLicense === '공공누리 제3유형' ? 'size-full object-contain' : 'size-full object-cover'}
        loading="lazy" onError={() => setFailed(true)} />
      <ImageCredit credit={place.imageCredit} license={place.imageLicense}
        sourceUrl={place.imageSourceUrl} className="bottom-1.5 right-1.5" />
    </div>
  );
}

type LatLngTuple = [number, number];

/**
 * 경로 길이 절반 지점과 그 지점의 진행 방향(화면 기준, 위쪽 0°·시계방향).
 * 하루 동선 규모(수십 km)에서는 cos 보정만으로 측지선 계산과 눈에 보이는 차이가 없다.
 */
function pathMidpoint(path: LatLngTuple[]): { pos: LatLngTuple; angle: number } | null {
  if (path.length < 2) return null;
  const cos = Math.cos((path[0][0] * Math.PI) / 180) || 1;

  const seg: number[] = [];
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    const d = Math.hypot((path[i][1] - path[i - 1][1]) * cos, path[i][0] - path[i - 1][0]);
    seg.push(d);
    total += d;
  }
  if (total === 0) return null;

  const half = total / 2;
  let acc = 0;
  for (let i = 0; i < seg.length; i++) {
    if (acc + seg[i] >= half) {
      const t = seg[i] === 0 ? 0 : (half - acc) / seg[i];
      const [lat1, lng1] = path[i];
      const [lat2, lng2] = path[i + 1];
      // 화면 y축은 위도와 반대 방향이므로, 북쪽(위도 증가)이 화면 위쪽 0°다.
      const angle = (Math.atan2((lng2 - lng1) * cos, lat2 - lat1) * 180) / Math.PI;
      return { pos: [lat1 + (lat2 - lat1) * t, lng1 + (lng2 - lng1) * t], angle };
    }
    acc += seg[i];
  }
  return null;
}

function StepMarker({
  lat, lng, label, name, fill, stroke, selected, onClick, markerRef,
}: {
  lat: number; lng: number; label: string; name: string; fill: string; stroke: string; selected: boolean;
  onClick: () => void;
  markerRef: (marker: L.Marker | null) => void;
}) {
  const icon = useMemo(() => stepIcon(fill, stroke, label, selected), [fill, stroke, label, selected]);
  return (
    <Marker
      ref={markerRef}
      position={[lat, lng]}
      icon={icon}
      zIndexOffset={selected ? 1000 : 0}
      title={`${label}번 ${name}`}
      eventHandlers={{ click: onClick }}
    />
  );
}

function transitDetail(distance: number | null, duration: number | null, approximate = false) {
  return [distance == null ? null : distance.toFixed(1) + 'km',
    duration == null ? null : approximate ? '약 ' + formatDuration(duration) : formatDuration(duration)].filter(Boolean).join(' · ');
}

function DayPolylines({ steps, daySteps, isDark }: { steps: ItineraryStep[]; daySteps: ItineraryStep[]; isDark: boolean }) {
  const paths = useMemo(() => {
    const mapped = new Set(steps.map(s => s.id));
    const ordered = [...daySteps].sort((a, b) => a.dayNumber - b.dayNumber || a.stepOrder - b.stepOrder);
    return ordered.flatMap((to, i) => {
      const from = ordered[i - 1];
      if (!from?.place || !to.place || !mapped.has(from.id) || !mapped.has(to.id) || from.dayNumber !== to.dayNumber) return [];
      const route = to.transportationRoute;
      if (route?.unreachable || route?.legs.some((leg) => leg.mode === 'FERRY')) return [];
      const parts = transitPaths(from, to);
      const key = from.id + '-' + to.id;
      if (parts.length) {
        return parts.map(({ path, distance, duration }, part) => ({
          dayNumber: to.dayNumber,
          key: key + '-' + part,
          path,
          actual: true,
          detail: transitDetail(distance, duration),
        }));
      }
      const shape = roadPath(from, to);
      const path: LatLngTuple[] = shape.length ? shape : [
        [from.place.latitude, from.place.longitude], [to.place.latitude, to.place.longitude],
      ];
      const actual = shape.length > 0;
      return [{
        dayNumber: to.dayNumber, key, path, actual,
        detail: transitDetail(to.transportationDistance, to.transportationDuration,
          !actual || isApproximateLeg(to.transportationMode, route, to.travelEstimated)),
      }];
    });
  }, [steps, daySteps]);

  return (
    <>
      {paths.map(({ dayNumber, key, path, actual, detail }) => {
        const color = getDayColor(dayNumber, isDark);
        const mid = pathMidpoint(path);
        return (
          <Fragment key={key}>
            <Polyline
              positions={path}
              pathOptions={{ color: color.line, opacity: actual ? 0.94 : 0.78, weight: actual ? 4 : 3, dashArray: actual ? undefined : '5 7' }}
            >
              {detail && <Tooltip sticky>{detail}</Tooltip>}
            </Polyline>
            {mid && (
              <Marker
                position={mid.pos}
                icon={arrowIcon(color.line, isDark ? '#171a20' : '#ffffff', mid.angle)}
                interactive={false}
                keyboard={false}
              />
            )}
          </Fragment>
        );
      })}
    </>
  );
}

function MapController({
  steps,
  selectedStepId,
}: {
  steps: ItineraryStep[];
  selectedStepId: number | null;
}) {
  const map = useMap();

  // center+zoom 고정이면 첫 스텝 주변만 보이고 멀리 간 핀이 화면 밖에 남는다.
  const fitKey = steps.map((s) => s.id).join(',');
  useEffect(() => {
    const pts = steps
      .filter((s) => s.place)
      .map((s): LatLngTuple => [s.place!.latitude, s.place!.longitude]);
    if (pts.length === 0) return;
    if (pts.length === 1) {
      map.setView(pts[0], 15);
      return;
    }
    map.fitBounds(L.latLngBounds(pts), { padding: [56, 56] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, fitKey]);

  /* 선택이 실제로 바뀔 때만 돈다. steps를 deps에 넣으면 Day 전환 때 남은 selectedStepId가
   * 위 fitBounds를 덮어쓰므로 steps는 ref로 읽는다. */
  const stepsRef = useRef(steps);
  stepsRef.current = steps;

  useEffect(() => {
    if (selectedStepId == null) return;
    const step = stepsRef.current.find((s) => s.id === selectedStepId);
    if (step?.place) {
      map.setView([step.place.latitude, step.place.longitude], 15);
    }
  }, [map, selectedStepId]);

  return null;
}

// 정보창의 열림 상태와 무관하게, 경로를 맞출 때 상단 여행 정보와 하단 장소 카드 자리를 확보한다.
function routePadding(width: number, height: number) {
  const desktop = window.matchMedia('(min-width: 64rem)').matches;
  const side = Math.min(76, Math.floor(Math.min(width, height) * .14));
  const top = desktop ? Math.min(192, height * .4) : Math.min(80, height * .2);
  const bottom = desktop ? Math.min(192, height * .32) : Math.min(184, height * .52);
  return {
    paddingTopLeft: L.point(side, top),
    paddingBottomRight: L.point(side, bottom),
  };
}

function ItineraryMapController({
  steps,
  selectedStepId,
  view,
  inspecting,
  onDismiss,
}: {
  steps: ItineraryStep[];
  selectedStepId: number | null;
  view: string;
  inspecting: boolean;
  onDismiss: () => void;
}) {
  const map = useMap();
  useMapEvent('click', onDismiss);
  // Leaflet이 mousedown 때 지도에 포커스를 주면 스크롤 영역이 움직여 핀을 놓칠 수 있다.
  // 키보드 탐색은 그대로 두고 포인터로 지도를 누를 때만 먼저 포커스를 맞춘다.
  useEffect(() => {
    const container = map.getContainer();
    const focusMap = () => container.focus({ preventScroll: true });
    container.addEventListener('mousedown', focusMap, true);
    return () => container.removeEventListener('mousedown', focusMap, true);
  }, [map]);

  const camera = useRef({ view, manual: false, syncing: false, fitted: '' });
  const [reset, setReset] = useState(0);
  const bounds = useMemo(() => L.latLngBounds(steps.flatMap(({ place }): LatLngTuple[] => (
    place && Number.isFinite(place.latitude) && Number.isFinite(place.longitude)
      ? [[place.latitude, place.longitude]] : []
  ))), [steps]);
  const selectedPoint = steps.find((step) => step.id === selectedStepId)?.place;
  const latitude = selectedPoint?.latitude;
  const longitude = selectedPoint?.longitude;

  useEffect(() => {
    const onMove = () => {
      if (!camera.current.syncing) camera.current.manual = true;
    };
    map.on('movestart zoomstart', onMove);
    return () => { map.off('movestart zoomstart', onMove); };
  }, [map]);

  useEffect(() => {
    if (camera.current.view !== view) {
      camera.current = { view, manual: false, syncing: false, fitted: '' };
    }
    const container = map.getContainer();
    function sync() {
      const { clientWidth: width, clientHeight: height } = container;
      if (!width || !height || !container.isConnected) return;
      const state = camera.current;
      const key = [width, height, bounds.toBBoxString(), reset].join(':');
      if (state.fitted === key) return;
      state.syncing = true;
      try {
        map.invalidateSize({ animate: false, debounceMoveend: true });
        if (!state.manual && bounds.isValid()) {
          map.fitBounds(bounds, { animate: false, maxZoom: 15, ...routePadding(width, height) });
        }
        state.fitted = key;
      } finally {
        state.syncing = false;
      }
    }
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(container);
    return () => observer.disconnect();
  }, [map, bounds, view, reset]);

  useEffect(() => {
    if (!inspecting) return;
    const container = map.getContainer();
    const sheet = container.closest('[data-trip-workspace]')?.querySelector<HTMLElement>('[data-map-detail]');
    if (!sheet) return;
    // 좁은 지도에서는 확대 버튼만 장소 정보 위로 올린다.
    const observer = new ResizeObserver(() => {
      const depth = container.getBoundingClientRect().bottom - sheet.getBoundingClientRect().top;
      container.style.setProperty('--detail-depth', depth + 'px');
    });
    observer.observe(sheet);
    return () => {
      observer.disconnect();
      container.style.removeProperty('--detail-depth');
    };
  }, [map, inspecting]);

  useEffect(() => {
    if (latitude == null || longitude == null) return;
    const container = map.getContainer();
    function revealSelection() {
      if (!camera.current.manual || latitude == null || longitude == null ||
          getComputedStyle(container).visibility === 'hidden') return;
      const { x: width, y: height } = map.getSize();
      const point = map.latLngToContainerPoint([latitude, longitude]);
      // 이미 보이는 핀은 가장자리에 있어도 움직이지 않는다.
      if (point.x >= 0 && point.x <= width && point.y >= 0 && point.y <= height) return;
      map.panInside([latitude, longitude], { animate: false, ...routePadding(width, height) });
    }
    revealSelection();
    map.on('resize', revealSelection);
    return () => { map.off('resize', revealSelection); };
  }, [map, latitude, longitude]);

  return (
    <button type="button" data-route-fit className={styles.fit} onClick={() => {
      map.stop();
      onDismiss();
      camera.current.manual = false;
      setReset(n => n + 1);
    }}>
      <Scan size={16} aria-hidden />전체 경로
    </button>
  );
}

// Leaflet의 기본 preclick 닫기는 핀 클릭보다 먼저 실행되어 같은 핀을 다시 열 수 없게 한다.
// 핀은 click을 지도에 전파하지 않으므로 배경을 누른 경우에만 여기서 닫는다.
function CloseOnMapClick() {
  const map = useMap();
  useMapEvent('click', () => map.closePopup());
  return null;
}

function useDayStepIndex(steps: ItineraryStep[]) {
  return useMemo(() => {
    const indexMap = new Map<number, number>();
    const dayCounters = new Map<number, number>();
    for (const step of [...steps].sort((a, b) => a.stepOrder - b.stepOrder)) {
      const count = (dayCounters.get(step.dayNumber) ?? 0) + 1;
      dayCounters.set(step.dayNumber, count);
      indexMap.set(step.id, count);
    }
    return indexMap;
  }, [steps]);
}

interface MapPanelInnerProps {
  daySteps: ItineraryStep[];
  steps: ItineraryStep[];
  selectedStepId: number | null;
  onMarkerClick: (stepId: number) => void;
  isDark: boolean;
  itineraryView?: string;
  readOnly?: boolean;
  onShowAlternatives?: (stepId: number) => void;
}

export default function MapPanelInner({
  steps,
  daySteps,
  selectedStepId,
  onMarkerClick,
  isDark,
  itineraryView,
  readOnly,
  onShowAlternatives,
}: MapPanelInnerProps) {
  const [infoStepId, setInfoStepId] = useState<number | null>(null);
  const dismiss = useCallback(() => setInfoStepId(null), []);
  const markerRefs = useRef(new Map<number, L.Marker>());

  const dayStepIndex = useDayStepIndex(daySteps);

  const firstPlace = steps[0]?.place;
  const center: LatLngTuple = firstPlace
    ? [firstPlace.latitude, firstPlace.longitude]
    : [37.5665, 126.978];

  const handleMarkerClick = useCallback(
    (stepId: number) => {
      onMarkerClick(stepId);
      setInfoStepId(infoStepId === stepId && selectedStepId === stepId ? null : stepId);
    },
    [onMarkerClick, selectedStepId, infoStepId],
  );

  const uniqueDays = useMemo(() => {
    const days = new Set(steps.map((s) => s.dayNumber));
    return Array.from(days).sort((a, b) => a - b);
  }, [steps]);

  const infoStep = infoStepId != null && (itineraryView == null || infoStepId === selectedStepId) ? steps.find((s) => s.id === infoStepId) : undefined;
  const stops = useMemo(() => [...steps].sort((a, b) => a.stepOrder - b.stepOrder), [steps]);
  const stopIndex = stops.findIndex(s => s.id === infoStep?.id);
  useEffect(() => {
    if (!itineraryView || !infoStep) return;
    function onEscape(e: KeyboardEvent) {
      if (e.key === 'Escape' && !document.querySelector('dialog[open], [aria-modal="true"], [role="menu"]')) dismiss();
    }
    document.addEventListener('keydown', onEscape);
    return () => document.removeEventListener('keydown', onEscape);
  }, [itineraryView, infoStep, dismiss]);

  const latitude = Number(infoStep?.place?.latitude ?? NaN);
  const longitude = Number(infoStep?.place?.longitude ?? NaN);
  const popupPosition = useMemo(() => (
    Number.isFinite(latitude) && Number.isFinite(longitude) ? L.latLng(latitude, longitude) : null
  ), [latitude, longitude]);

  return (
    <div className={`relative w-full h-full ${itineraryView ? styles.mapFrame : ''}`}
      data-inspecting={!!infoStep && !!itineraryView}>
      {/* Leaflet 자체 크롬은 라이트 고정이라 다크에서 흰 사각형으로 튄다.
          이 지도만의 문제라 globals.css가 아니라 소비자 옆에서 테마 토큰으로 덮는다. */}
      <style>{`
        /* isolation: Leaflet 내부 pane은 z-index 400~800을 쓴다. 스태킹 컨텍스트를 만들지
           않으면 그 숫자가 바깥 범례·헤더와 직접 경쟁한다. */
        .leaflet-container { background: var(--surface-2); font: inherit; isolation: isolate; }
        .leaflet-container a { color: var(--muted); }
        /* 표기 의무 문구라 잘라 숨기지 않고 한 줄 가로 스크롤로 둔다. 폭 기준을 지도로 잡으려고
           오른쪽 아래 컨트롤 칸을 지도 폭만큼 펼친다(이 칸은 pointer-events: none이라 지도 조작을 막지 않는다). */
        .leaflet-bottom.leaflet-right { left: 0; }
        .leaflet-container .leaflet-control-attribution {
          background: color-mix(in srgb, var(--card-bg) 94%, transparent);
          color: var(--text-2);
          font-size: 10px;
          white-space: nowrap;
          max-width: calc(100% - 8px);
          overflow-x: auto;
          scrollbar-width: thin;
        }
        .leaflet-bar, .leaflet-bar a {
          background: var(--card-bg);
          color: var(--text-2);
          border-color: var(--card-border);
        }
        .leaflet-bar a:hover { background: var(--surface-hover); color: var(--foreground); }
        .leaflet-popup-content-wrapper, .leaflet-popup-tip {
          background: var(--card-bg);
          color: var(--foreground);
          box-shadow: 0 4px 16px rgb(0 0 0 / 0.18);
        }
        .leaflet-touch .leaflet-bar.leaflet-control-zoom {
          margin: 0 14px 14px 0;
          border: none;
          border-radius: 12px;
          overflow: hidden;
          box-shadow: 0 2px 10px color-mix(in srgb,var(--print-ink) 16%,transparent);
        }
        .leaflet-touch .leaflet-bar.leaflet-control-zoom a { width: 40px; height: 40px; line-height: 40px; }
        .shg-step-marker[data-linked]::before {
          content: '';
          position: absolute;
          top: 50%;
          left: 50%;
          z-index: -1;
          width: var(--leader-length);
          height: 2px;
          background: var(--accent);
          pointer-events: none;
          transform-origin: left center;
          transform: rotate(var(--leader-angle));
        }
        .shg-step-marker:hover > div, .shg-step-marker:focus-visible > div { transform: scale(1.12); }
        .leaflet-popup-content-wrapper { border-radius: 10px; }
        .leaflet-popup-content { margin: 12px 14px; max-width: calc(100vw - 68px); }
        .leaflet-popup-content p { margin: 4px 0; }
        .leaflet-container a.leaflet-popup-close-button {
          width: 30px; height: 30px; display: grid; place-items: center;
          background: var(--card-bg); color: var(--text-2); border-radius: 50%;
        }
      `}</style>

      <MapContainer
        center={center}
        zoom={13}
        maxZoom={TILE_MAX_ZOOM}
        zoomSnap={itineraryView ? .25 : 1}
        zoomControl={itineraryView == null}
        style={{ width: '100%', height: '100%' }}
        className="z-0"
      >
        {!itineraryView && <CloseOnMapClick />}
        <MapBase isDark={isDark} itinerary
          domestic={steps.length > 0 && steps.every(step => step.place?.country === 'KR')} />
        {itineraryView != null && <ZoomControl position="bottomright" />}
        {itineraryView != null ? (
          <ItineraryMapController steps={steps} selectedStepId={selectedStepId} view={itineraryView}
            inspecting={!!infoStep} onDismiss={dismiss} />
        ) : (
          <>
            <ResizeSync />
            <MapController steps={steps} selectedStepId={selectedStepId} />
          </>
        )}
        <DayPolylines steps={steps} daySteps={daySteps} isDark={isDark} />
        {itineraryView && <RouteLabels markers={markerRefs} steps={steps} selected={selectedStepId} inspecting={!!infoStep} />}

        {steps.map((step) => {
          if (!step.place) return null;
          const isSelected = step.id === selectedStepId;
          const color = getDayColor(step.dayNumber, isDark);
          const indexInDay = dayStepIndex.get(step.id) ?? 0;

          return (
            <StepMarker
              // title은 Leaflet이 생성 때만 읽어 번호·장소가 바뀌면 다시 만들어야 한다.
              key={`${step.id}-${indexInDay}-${displayName(step.place)}`}
              markerRef={marker => {
                if (marker) markerRefs.current.set(step.id, marker);
                else markerRefs.current.delete(step.id);
              }}
              lat={step.place.latitude}
              lng={step.place.longitude}
              label={String(indexInDay)}
              name={displayName(step.place)}
              fill={color.bg}
              stroke={isSelected ? 'var(--print-sky)' : 'var(--print-paper)'}
              selected={isSelected}
              onClick={() => handleMarkerClick(step.id)}
            />
          );
        })}

        {/* 같은 마커 재클릭이 토글로 동작하려면 열림 상태를 우리가 들고 있어야 해서 독립 Popup을 쓴다.
            `remove`는 ×·배경클릭과 언마운트 모두에서 불리므로 prev를 비교해 다른 스톱으로 옮긴 경우를 거른다. */}
        {!itineraryView && infoStep?.place && popupPosition && (
          <Popup
            key={infoStep.id}
            position={popupPosition}
            offset={[0, -16]}
            closeOnClick={false}
            eventHandlers={{
              remove: () => setInfoStepId((prev) => (prev === infoStep.id ? null : prev)),
            }}
          >
            {(() => {
              const place = infoStep.place!;
              const original = originalName(place);
              const color = getDayColor(infoStep.dayNumber, isDark);
              return (
                <div className="text-sm min-w-[180px] max-w-[220px]">
                  <PopupPhoto key={place.id + ':' + place.imageUrl} place={place} />
                  <div className="flex items-center gap-1.5 mb-1">
                    <span
                      className="inline-block w-3 h-3 rounded-full"
                      style={{ backgroundColor: color.bg }}
                    />
                    <span className="text-xs text-muted-2">{infoStep.dayNumber}일차</span>
                  </div>
                  <p className="font-semibold text-foreground">{displayName(place)}</p>
                  {original && (
                    <p lang={originalNameLang(place)} className="text-xs text-muted-2">{original}</p>
                  )}
                  <p className="text-muted text-xs mt-0.5 break-all">{place.address}</p>
                  {placeCategoryLabel(place.category) && (
                    <p className="text-accent text-xs mt-0.5">
                      {placeCategoryLabel(place.category)}
                    </p>
                  )}
                  {/* 별점은 데이터라 amber(경고 계열)나 상태색을 쓰지 않는다 */}
                  {place.rating != null && (
                    <div className="flex items-center gap-1 text-xs mt-0.5 text-text-2">
                      <Star size={12} className="fill-current" aria-hidden="true" />
                      <span>{place.rating}</span>
                    </div>
                  )}
                  {infoStep.startTime && infoStep.endTime && (
                    <p className="text-muted-2 text-xs mt-0.5 tabular-nums">
                      {infoStep.startTime} - {infoStep.endTime}
                    </p>
                  )}
                </div>
              );
            })()}
          </Popup>
        )}
      </MapContainer>

      {itineraryView && infoStep && (
        <MapStopDetail
          step={infoStep}
          number={dayStepIndex.get(infoStep.id) ?? stopIndex + 1}
          previous={stops[stopIndex - 1]}
          next={stops[stopIndex + 1]}
          readOnly={readOnly}
          onSelect={handleMarkerClick}
          onClose={dismiss}
          onShowAlternatives={onShowAlternatives ? id => {
            dismiss();
            onShowAlternatives(id);
          } : undefined}
        />
      )}

      {uniqueDays.length > 1 && (
        <div className="absolute top-3 left-3 bg-card-bg/90 backdrop-blur-sm rounded-[10px] shadow-md border border-card-border px-3 py-2 flex flex-col gap-1 z-10">
          {uniqueDays.map((day) => {
            const color = getDayColor(day, isDark);
            return (
              <div key={day} className="flex items-center gap-2 text-xs">
                <span
                  className="w-3 h-3 rounded-full"
                  style={{ backgroundColor: color.bg }}
                />
                <span className="text-text-2">{day}일차</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
