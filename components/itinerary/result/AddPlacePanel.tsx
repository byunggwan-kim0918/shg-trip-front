'use client';

import { useState } from 'react';
import { Plus, Search } from 'lucide-react';
import type { ItineraryStep, Place } from '@/lib/types/itinerary';
import PlacePhotoButton from '@/components/common/PlacePhotoButton';
import { searchPlacesNear } from '@/lib/data/itineraryService';
import { displayName } from '@/lib/utils/placeName';

interface Props {
  dayNumber: number;
  steps: ItineraryStep[];
  /** 일정 전체에 이미 있는 장소. 서버는 일정 안 중복을 받지 않는다. */
  placeIds: number[];
  disabled?: boolean;
  /** @returns 넣었으면 true */
  onAdd: (placeId: number) => Promise<boolean>;
}

/** 그날 장소들의 가운데. 이름 검색을 그날 동선 둘레로 좁힌다. */
function centerOf(steps: ItineraryStep[]): { lat: number; lng: number } | null {
  const points = steps.map(step => step.place).filter((place): place is Place => {
    if (!place) return false;
    const { latitude, longitude } = place;
    return Number.isFinite(latitude) && Number.isFinite(longitude)
      && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 && (latitude !== 0 || longitude !== 0);
  });
  if (!points.length) return null;
  const radians = Math.PI / 180;
  let x = 0;
  let y = 0;
  let z = 0;
  for (const { latitude, longitude } of points) {
    const lat = latitude * radians;
    const lng = longitude * radians;
    x += Math.cos(lat) * Math.cos(lng);
    y += Math.cos(lat) * Math.sin(lng);
    z += Math.sin(lat);
  }
  if (Math.hypot(x, y, z) < 1e-10) return { lat: points[0].latitude, lng: points[0].longitude };
  return { lat: Math.atan2(z, Math.hypot(x, y)) / radians, lng: Math.atan2(y, x) / radians };
}

export default function AddPlacePanel({ dayNumber, steps, placeIds, disabled = false, onAdd }: Props) {
  const [keyword, setKeyword] = useState('');
  const [results, setResults] = useState<Place[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const center = centerOf(steps);
  const existing = new Set(placeIds);

  const search = async () => {
    const q = keyword.trim();
    if (!q || !center) return;
    setSearching(true);
    setError(null);
    try {
      setResults(await searchPlacesNear(q, center.lat, center.lng));
    } catch (e) {
      setError(e instanceof Error ? e.message : '장소를 찾지 못했습니다.');
    } finally {
      setSearching(false);
    }
  };

  if (!center) return null;
  return (
    <section className="mt-3 rounded-[12px] border border-dashed border-card-border p-3" aria-label={`Day ${dayNumber}에 장소 넣기`}>
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <input
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="이 날 동선 근처에서 넣을 장소 이름"
          maxLength={50}
          className="min-w-0 flex-1 rounded-lg border border-card-border bg-card-bg px-3 py-2 text-sm text-foreground placeholder:text-muted-2"
          aria-label="넣을 장소 이름"
        />
        <button
          type="submit"
          disabled={disabled || searching || !keyword.trim()}
          className="inline-flex h-9 items-center gap-1 rounded-lg bg-accent px-3 text-sm font-bold text-accent-fg disabled:opacity-40"
        >
          <Search size={14} aria-hidden="true" /> 찾기
        </button>
      </form>
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
      {results && results.length === 0 && <p className="mt-2 text-xs text-muted">이 날 동선 근처에서 찾지 못했어요.</p>}
      {results && results.length > 0 && (
        <ul className="mt-2 divide-y divide-card-border">
          {results.map((p) => (
            <li key={p.id} className="flex items-center gap-2 py-2">
              <PlacePhotoButton place={p} small />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-foreground">{displayName(p)}</span>
                <span className="block truncate text-xs text-muted-2">{p.address}</span>
              </span>
              <button
                type="button"
                disabled={disabled || existing.has(p.id)}
                onClick={async () => {
                  if (await onAdd(p.id)) {
                    setResults(null);
                    setKeyword('');
                  }
                }}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-card-border px-2.5 text-xs font-bold text-text-2 transition-colors hover:bg-surface-hover disabled:opacity-40"
              >
                <Plus size={13} aria-hidden="true" /> {existing.has(p.id) ? '일정에 있음' : '넣기'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
