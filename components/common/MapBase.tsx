'use client';

import { useEffect, useState } from 'react';
import L from 'leaflet';
import { TileLayer, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// side effect: L.maplibreGL()을 등록한다. 타입도 이 패키지가 leaflet 모듈에 덧붙인다.
import '@maplibre/maplibre-gl-leaflet';

/* 번들러를 거치면 maplibre가 import.meta.url 옆에서 워커를 못 찾아 베이스맵만 백지가 된다.
 * 파일은 predev/prebuild가 public/으로 복사한다(scripts/copy-maplibre-worker.mjs). */
setWorkerUrl('/maplibre-gl-worker.mjs');

/**
 * cartocdn은 키 없이 200 + 워터마크 타일을 돌려줘 성공처럼 보이고 지도는 비므로 키·한도가 없는 OpenFreeMap을 쓴다.
 * 어트리뷰션은 OpenFreeMap·OpenMapTiles·OSM 모두 표기를 요구해 지우면 약관 위반이다.
 */
const STYLE_LIGHT = 'https://tiles.openfreemap.org/styles/positron';
const STYLE_DARK = 'https://tiles.openfreemap.org/styles/dark';
const VECTOR_ATTRIBUTION =
  '&copy; <a href="https://openfreemap.org">OpenFreeMap</a> · ' +
  '&copy; <a href="https://www.openmaptiles.org/">OpenMapTiles</a> · ' +
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/** WebGL이 없는 환경(구형 브라우저·GPU 차단)용 래스터 폴백. 다크 변형은 없다. */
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

/** maplibre `setStyle`은 스타일 로드가 비동기라 전환 중 한 프레임이 비므로 테마가 바뀌면 레이어째 갈아끼운다. */
interface MapStyle {
  isDark: boolean;
  itinerary?: boolean;
  domestic?: boolean;
}

function VectorBasemap({ isDark, itinerary, domestic }: MapStyle) {
  const map = useMap();

  useEffect(() => {
    // 브릿지는 이 값을 Leaflet 어트리뷰션 컨트롤에 넘긴다. 표기 의무가 걸린 문자열을
    // 외부 스타일 파일의 attribution에 맡기지 않는다.
    const layer = L.maplibreGL({
      style: isDark ? STYLE_DARK : STYLE_LIGHT,
      attributionControl: { customAttribution: VECTOR_ATTRIBUTION },
    });
    layer.addTo(map);
    const vector = layer.getMaplibreMap();
    function styleItinerary() {
      const tokens = getComputedStyle(map.getContainer());
      const color = (key: string) => tokens.getPropertyValue('--route-' + key).trim();
      for (const item of vector.getStyle().layers) {
        if (!('source-layer' in item)) continue;
        const source = item['source-layer'];
        if (item.type === 'fill' && (source === 'water' || source === 'park')) {
          vector.setPaintProperty(item.id, 'fill-color', color(source));
        } else if (item.type === 'line' && source === 'transportation'
          && /^highway_(minor|path|major_inner|motorway(_bridge)?_inner)$/.test(item.id)) {
          // 도로 외곽선과 철도·터널은 기본 스타일을 유지한다.
          vector.setPaintProperty(item.id, 'line-color', color(item.id.endsWith('inner') ? 'main-road' : 'road'));
        } else if (item.type === 'symbol' && item.layout?.['text-field']
          && (source === 'place' || source === 'transportation_name' || source === 'water_name')
          && !item.id.includes('shield')) {
          // 국내는 현지 이름이 한글이므로 로마자 병기를 생략한다. 해외는 번역이 없으면 원래 표기를 유지한다.
          const original = item.layout['text-field'];
          if (Array.isArray(original)) {
            vector.setLayoutProperty(item.id, 'text-field', ['coalesce', ['get', 'name:ko'], ['get', 'name_ko'],
              domestic ? ['coalesce', ['get', 'name'], original] : original]);
          }
          vector.setPaintProperty(item.id, 'text-color', color('label'));
          vector.setPaintProperty(item.id, 'text-halo-color', color('halo'));
          vector.setPaintProperty(item.id, 'text-halo-width', 1.25);
        }
      }
    }
    if (itinerary) vector.once('load', styleItinerary);
    return () => {
      if (itinerary) vector.off('load', styleItinerary);
      map.removeLayer(layer);
    };
  }, [map, isDark, itinerary, domestic]);

  return null;
}

/**
 * 모바일 폭에서 "Leaflet |" 접두어까지 붙으면 표기가 두 줄로 넘친다. Leaflet(BSD)은 지도 위 표기 의무가 없어 접두어만 뺀다.
 */
function AttributionPrefix() {
  const map = useMap();
  useEffect(() => {
    map.attributionControl?.setPrefix(false);
  }, [map]);
  return null;
}

/** Leaflet은 창 resize만 감지하므로 사이드바 토글처럼 컨테이너만 변하면 직접 크기를 다시 재야 한다. */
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

export default function MapBase({ isDark, itinerary, domestic }: MapStyle) {
  const [webgl] = useState(hasWebGL);
  return (
    <>
      {webgl ? (
        <VectorBasemap isDark={isDark} itinerary={itinerary} domestic={domestic} />
      ) : (
        <TileLayer url={RASTER_FALLBACK} attribution={RASTER_ATTRIBUTION} maxZoom={TILE_MAX_ZOOM} />
      )}
      <AttributionPrefix />
    </>
  );
}
