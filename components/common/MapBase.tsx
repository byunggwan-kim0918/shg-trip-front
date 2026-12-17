'use client';

import { useEffect, useState } from 'react';
import { canPrepareMap, clientMap, loadVector } from './mapResources';
import { styleFor, tileIndex, baseFont } from './mapAssets';
import { preload } from 'react-dom';
import { TileLayer, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

/** WebGL이 없는 환경(구형 브라우저·GPU 차단)용 래스터 폴백. */
const RASTER_FALLBACK = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const RASTER_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export const TILE_MAX_ZOOM = 19;

/** maplibre는 WebGL을 요구한다. 없으면 캔버스가 조용히 비므로 미리 가른다. */
function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export interface MapStyle {
  isDark: boolean;
  itinerary?: boolean;
  domestic?: boolean;
}

function MapLifecycle() {
  const map = useMap();
  useEffect(() => {
    // 좁은 지도에서도 출처가 한 줄에 들어가도록 Leaflet 접두어만 뺀다.
    map.attributionControl?.setPrefix(false);

    // Leaflet 1.9.4의 stop()은 줌 종료 타이머를 취소하지 않는다. 제거한 지도에서만
    // _onZoomTransitionEnd가 사라진 mapPane을 참조하지 않도록 처리한다.
    const cancelPendingZoom = () => {
      if ('_animatingZoom' in map && map._animatingZoom === true) map._animatingZoom = false;
    };
    map.on('unload', cancelPendingZoom);
    return () => { map.off('unload', cancelPendingZoom); };
  }, [map]);
  return null;
}

/** Leaflet은 창 resize만 감지하므로 일정 폭 조절처럼 컨테이너만 변하면 직접 크기를 다시 재야 한다. */
export function ResizeSync() {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    const observer = new ResizeObserver(() => {
      // 화면 전환 때 사라지는 지도까지 갱신하면 다음 프레임에 MapLibre가 제거된 레이어의 줌을 읽는다.
      if (!container.isConnected || !container.clientWidth || !container.clientHeight) return;
      map.invalidateSize();
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [map]);
  return null;
}

const VectorBasemap = clientMap(loadVector);
const fetchHint = { as: 'fetch', crossOrigin: 'anonymous' } as const;

function Background({ visible, ...props }: MapStyle & { visible: boolean }) {
  const [slow, setSlow] = useState(false);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!visible || settled) return;
    const timer = setTimeout(() => setSlow(true), 1500);
    return () => clearTimeout(timer);
  }, [visible, settled]);

  const styleUrl = styleFor(props.isDark);
  if (visible) preload(styleUrl, fetchHint);
  if (visible && props.itinerary && canPrepareMap()) {
    // 두 스타일에 공통인 전역 색인과 기본 글꼴만 병렬로 받는다. 좌표·타일 선택은 MapLibre에 맡긴다.
    preload(tileIndex, fetchHint);
    preload(baseFont, fetchHint);
  }

  return (
    <>
      <VectorBasemap enabled={visible} {...props} styleUrl={styleUrl} onSettled={setSettled} />
      {visible && slow && !settled && (
        <span role="status" className="pointer-events-none absolute bottom-[calc(var(--control-bottom,24px)+var(--control-size,0px)+8px)] left-3 z-[450] rounded-md bg-card-bg px-2 py-1 text-xs text-muted shadow-sm">
          배경 지도 불러오는 중…
        </span>
      )}
    </>
  );
}

export default function MapBase({ visible = true, ...props }: MapStyle & { visible?: boolean }) {
  const [webgl] = useState(hasWebGL);
  return (
    <>
      {webgl ? (
        <Background key={String(props.isDark)} {...props} visible={visible} />
      ) : visible && (
        <TileLayer className="shg-raster-map" url={RASTER_FALLBACK} attribution={RASTER_ATTRIBUTION} maxZoom={TILE_MAX_ZOOM} />
      )}
      <MapLifecycle />
    </>
  );
}
