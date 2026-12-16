'use client';

import { useEffect, useState } from 'react';
import L from 'leaflet';
import { useMap } from 'react-leaflet';
import type { MapStyle } from './MapBase';
import { clearPrewarmedResources, prewarm, setWorkerUrl, type TransformStyleFunction } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// side effect: L.maplibreGL()을 등록한다. 타입도 이 패키지가 leaflet 모듈에 덧붙인다.
import '@maplibre/maplibre-gl-leaflet';

/* 번들러를 거치면 maplibre가 import.meta.url 옆에서 워커를 못 찾아 베이스맵만 백지가 된다.
 * 파일은 predev/prebuild가 public/으로 복사한다(scripts/copy-maplibre-worker.mjs). */
setWorkerUrl('/maplibre-gl-worker.mjs');

let activeMaps = 0;
let warmed = false;
let releaseTimer: ReturnType<typeof setTimeout> | undefined;

function releaseWhenIdle() {
  clearTimeout(releaseTimer);
  if (!warmed || activeMaps) return;
  releaseTimer = setTimeout(() => {
    if (activeMaps) return;
    clearPrewarmedResources();
    warmed = false;
  }, 60_000);
}

export function prepareWorkers() {
  if (!warmed) {
    prewarm();
    warmed = true;
  }
  releaseWhenIdle();
}

/**
 * cartocdn은 키 없이 200 + 워터마크 타일을 돌려줘 성공처럼 보이고 지도는 비므로 키·한도가 없는 OpenFreeMap을 쓴다.
 * 어트리뷰션은 OpenFreeMap·OpenMapTiles·OSM 모두 표기를 요구해 지우면 약관 위반이다.
 */
const VECTOR_ATTRIBUTION =
  '&copy; <a href="https://openfreemap.org">OpenFreeMap</a> · ' +
  '&copy; <a href="https://www.openmaptiles.org/">OpenMapTiles</a> · ' +
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

interface Props extends MapStyle {
  styleUrl: string;
  onSettled: (settled: boolean) => void;
}

export default function VectorBasemap({ isDark, itinerary, domestic, styleUrl, onSettled }: Props) {
  const map = useMap();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // 브릿지는 이 값을 Leaflet 어트리뷰션 컨트롤에 넘긴다. 표기 의무가 걸린 문자열을
    // 외부 스타일 파일의 attribution에 맡기지 않는다.
    const layer = L.maplibreGL({
      // 반 단계 축소할 때 캔버스가 1/√2로 줄어들어 양쪽에 약 21%씩 더 그려야 한다.
      ...(itinerary && map.options.zoomDelta === .5 ? { padding: .22 } : {}),
      attributionControl: { customAttribution: VECTOR_ATTRIBUTION },
    });
    layer.addTo(map);
    activeMaps++;
    clearTimeout(releaseTimer);
    const vector = layer.getMaplibreMap();
    const onLoad = () => onSettled(true);
    vector.once('load', onLoad);
    // 첫 프레임부터 현재 테마로 그린다. 스타일 로드 직후의 색 전환과 지명 재배치를 피한다.
    const styleMap: TransformStyleFunction = (_, style) => {
      const tokens = getComputedStyle(map.getContainer());
      const color = (key: string) => tokens.getPropertyValue('--route-' + key).trim();
      for (const item of style.layers) {
        if (isDark && item.type === 'background') {
          (item.paint ??= {})['background-color'] = color('land');
        }
        if (!('source-layer' in item)) continue;
        const source = item['source-layer'];
        if (isDark && item.type === 'fill' && source === 'building') {
          (item.paint ??= {})['fill-color'] = color('building');
          (item.paint ??= {})['fill-outline-color'] = color('land');
        } else if (isDark && item.type === 'fill' && (source === 'landuse' || source === 'landcover')) {
          // 어두운 스타일이 참조하는 wood-pattern은 공개 아이콘 목록에 없어 숲 색만 사용한다.
          if (item.paint?.['fill-pattern'] === 'wood-pattern') delete item.paint['fill-pattern'];
          (item.paint ??= {})['fill-color'] = color(/park|wood/.test(item.id) ? 'park' : 'land');
        } else if (isDark && item.type === 'fill' && (source === 'aeroway' || source === 'transportation')) {
          (item.paint ??= {})['fill-color'] = color('building');
        } else if (isDark && item.type === 'line' && source === 'aeroway') {
          (item.paint ??= {})['line-color'] = color('road');
        } else if (isDark && item.type === 'line' && source === 'transportation' && item.id.startsWith('railway')) {
          (item.paint ??= {})['line-color'] = color(item.id.endsWith('dashline') ? 'land' : 'road');
        } else if (isDark && item.type === 'line' && source === 'waterway') {
          (item.paint ??= {})['line-color'] = color('water');
        } else if (isDark && item.type === 'line' && source === 'transportation' && /_(casing|subtle)$/.test(item.id)) {
          (item.paint ??= {})['line-color'] = color('road');
        } else if (item.type === 'fill' && (source === 'water' || source === 'park')) {
          (item.paint ??= {})['fill-color'] = color(source);
        } else if (item.type === 'line' && source === 'transportation'
          && (/^highway_(minor|path|major_inner|motorway(_bridge)?_inner)$/.test(item.id)
            || (isDark && /^(highway|bridge|tunnel)_/.test(item.id)))) {
          // 일반 도로와 간선도로의 명도를 구분한다.
          (item.paint ??= {})['line-color'] = color(item.id.endsWith('inner') ? 'main-road' : 'road');
        } else if (item.type === 'symbol' && item.layout?.['text-field']
          && (source === 'place' || source === 'transportation_name' || source === 'water_name')
          && !item.id.includes('shield')) {
          // 국내는 현지 이름이 한글이므로 로마자 병기를 생략한다. 해외는 번역이 없으면 원래 표기를 유지한다.
          const original = item.layout['text-field'];
          if (itinerary && Array.isArray(original)) {
            item.layout['text-field'] = ['coalesce', ['get', 'name:ko'], ['get', 'name_ko'],
              domestic ? ['coalesce', ['get', 'name'], original] : original];
          }
          (item.paint ??= {})['text-color'] = color(isDark && source === 'transportation_name' ? 'street-label' : 'label');
          (item.paint ??= {})['text-halo-color'] = color('halo');
          (item.paint ??= {})['text-halo-width'] = 1.25;
        }
      }
      return style;
    };
    // 개별 타일·글꼴 오류는 지도를 교체하지 않는다. 스타일을 못 받은 경우에만 재시도를 제공한다.
    function checkStyle() {
      if (!vector.getStyle()) {
        onSettled(true);
        setFailed(true);
      }
    }
    vector.on('error', checkStyle);
    vector.setStyle(styleUrl, { transformStyle: itinerary || isDark ? styleMap : undefined });
    return () => {
      vector.off('load', onLoad);
      vector.off('error', checkStyle);
      map.removeLayer(layer);
      activeMaps--;
      releaseWhenIdle();
    };
  }, [map, isDark, itinerary, domestic, styleUrl, attempt, onSettled]);

  if (!failed) return null;
  return (
    <button type="button" ref={node => { if (node) L.DomEvent.disableClickPropagation(node); }}
      className="absolute bottom-[calc(var(--control-bottom,24px)+var(--control-size,0px)+8px)] left-1/2 z-[850] min-h-10 -translate-x-1/2 whitespace-nowrap rounded-xl bg-card-bg px-3 text-sm font-semibold text-accent-weak-fg shadow-md"
      onClick={() => {
        onSettled(false);
        setFailed(false);
        setAttempt(value => value + 1);
        map.getContainer().focus({ preventScroll: true });
      }}>
      배경 지도 다시 불러오기
    </button>
  );
}
