import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronRight } from 'lucide-react';
import { fetchItinerary } from '@/lib/data/itineraryService';
import { ROUTES } from '@/lib/routes';
import { groupStepsByDay } from '@/lib/types/itinerary';
import { displayName } from '@/lib/utils/placeName';
import { normalizeText } from '@/lib/utils/text';
import styles from './itineraryList.module.css';

type RouteDay = { day: number; places: string[] };

function stopSummary(places: string[]) {
  const first = places.slice(0, 2).join(', ');
  return places.length > 2 ? `${first} 외 ${places.length - 2}곳` : first;
}

// 검색·필터로 대표 여행이 잠시 가려져도 같은 상세를 다시 요청하지 않는다.
export function useTripDays(id: number | undefined) {
  const [preview, setPreview] = useState<{ id: number; days: RouteDay[] }>();
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    fetchItinerary(id, controller.signal).then(trip => {
      if (controller.signal.aborted) return;
      const days = groupStepsByDay(trip.id === id ? trip.steps : []).map(group => ({
        day: group.dayNumber,
        places: group.steps.map(({ place }) => place ? normalizeText(displayName(place)) : '').filter(Boolean),
      })).filter(group => group.places.length);
      setPreview({ id, days });
    }).catch(() => {
      // 미리보기를 받지 못해도 목록과 상세 진입은 그대로 둔다.
      if (!controller.signal.aborted) setPreview({ id, days: [] });
    });
    return () => controller.abort();
  }, [id]);
  return preview?.id === id ? preview?.days : undefined;
}

export default function TripDayLinks({ id, days, today, duration }: {
  id: number;
  days?: RouteDay[];
  today: number;
  duration: number;
}) {
  const [expanded, setExpanded] = useState(false);
  if (!days) return <div className={`${styles.days} shg-wait`} aria-hidden>
    {Array.from({ length: Math.min(2, duration) }, (_, i) => (
      <div key={i} className="flex h-11 items-center gap-4">
        <div className="bg-skeleton h-3 w-9 rounded" />
        <div className="bg-skeleton h-3 w-1/2 rounded" />
      </div>
    ))}
  </div>;
  if (!days.length) return null;
  const current = days.findIndex(group => group.day === today);
  const start = Math.max(0, Math.min(current, days.length - 2));
  const visible = expanded ? days : days.slice(start, start + 2);

  return (
    <nav aria-label="날짜별 일정" className={styles.days}>
      {visible.map(({ day, places }) => (
        <Link key={day} href={ROUTES.tripDay(id, day)} prefetch={false}
          className={styles.dayLink} aria-current={day === today ? 'date' : undefined}
          aria-label={`${day}일차${day === today ? ' 오늘' : ''} 일정 보기 · ${stopSummary(places)}`}>
          <span className={styles.dayLabel}>{day === today ? '오늘' : `${day}일차`}</span>
          <span className={styles.stops}>
            <span>{places[0]}</span>
            {places.length > 1 && <><ArrowRight size={13} aria-hidden /><span>{places[1]}</span></>}
          </span>
          {places.length > 2 && <span className={`${styles.moreStops} ${styles.fullCount}`}>외 {places.length - 2}곳</span>}
          {places.length > 1 && <span className={`${styles.moreStops} ${styles.compactCount}`}>외 {places.length - 1}곳</span>}
          <ChevronRight size={16} aria-hidden />
        </Link>
      ))}
      {days.length > 2 && (
        <button type="button" className={styles.moreDays} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? '접기' : `전체 ${days.length}일 펼치기`} <ChevronDown size={15} aria-hidden />
        </button>
      )}
    </nav>
  );
}
