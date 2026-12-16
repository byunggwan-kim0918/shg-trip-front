'use client';

import { useMemo } from 'react';
import { clientMap } from '@/components/common/mapResources';
import { loadMapPanel } from './warmMap';
import { MapPin } from 'lucide-react';
import { MapPlaceholder } from './ItinerarySkeleton';
import type { ItineraryStep } from '@/lib/types/itinerary';
import { useAppStore } from '@/lib/stores';

const MapPanelInner = clientMap(loadMapPanel, MapPlaceholder);

interface MapPanelProps {
  showBackground?: boolean;
  steps: ItineraryStep[];
  selectedDay?: number;
  itineraryId?: number;
  selectedStepId: number | null;
  onMarkerClick: (stepId: number) => void;
  readOnly?: boolean;
  onShowAlternatives?: (stepId: number) => void;
}

export default function MapPanel({ showBackground = true, steps, selectedDay, itineraryId, selectedStepId, onMarkerClick, readOnly, onShowAlternatives }: MapPanelProps) {
  /* MutationObserver 콜백은 테마 전환 스냅샷 뒤에 와서 지도만 늦게 바뀐다.
   * store 값은 apply()가 classList 토글과 같은 flushSync 안에서 커밋하므로 같은 스냅샷에 들어간다. */
  const isDark = useAppStore((s) => s.theme === 'dark');

  const daySteps = useMemo(() => selectedDay ? steps.filter(s => s.dayNumber === selectedDay) : steps, [steps, selectedDay]);
  const filteredSteps = useMemo(() => daySteps.filter((step) => {
    const place = step.place;
    return place != null
      && Number.isFinite(place.latitude) && Number.isFinite(place.longitude)
      && (place.latitude !== 0 || place.longitude !== 0);
  }), [daySteps]);

  if (filteredSteps.length === 0) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-surface-2 text-muted text-sm">
        <div className="text-center">
          <MapPin size={24} className="mx-auto mb-2" aria-hidden="true" />
          <p>장소 좌표 정보가 없어 지도를 표시할 수 없습니다.</p>
        </div>
      </div>
    );
  }

  // 모바일 부모가 높이를 고정하고 overflow-hidden이라 min-h를 두면 하단 어트리뷰션이 잘린다.
  // 타일 약관(OSM·OpenFreeMap)이 저작자 표시 노출을 요구하므로 높이는 부모가 정한다.
  return (
    <div className="w-full h-full">
      <MapPanelInner
        steps={filteredSteps}
        daySteps={daySteps}
        showBackground={showBackground}
        selectedStepId={selectedStepId}
        onMarkerClick={onMarkerClick}
        isDark={isDark}
        readOnly={readOnly}
        onShowAlternatives={onShowAlternatives}
        itineraryView={itineraryId == null ? undefined : `${itineraryId}:${selectedDay ?? 'all'}`}
      />
    </div>
  );
}
