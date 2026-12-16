import Link from 'next/link';
import { warmTrip } from '@/components/itinerary/result/warmMap';
import { useEffect, useId, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronRight, ArrowUpRight } from 'lucide-react';
import { fetchItinerary } from '@/lib/data/itineraryService';
import { ROUTES } from '@/lib/routes';
import { groupStepsByDay } from '@/lib/types/itinerary';
import { displayName } from '@/lib/utils/placeName';
import { normalizeText } from '@/lib/utils/text';
import { shortDate } from '@/lib/utils/tripStatus';
import styles from './itineraryList.module.css';

type Stop = { name: string; time?: string };
type RouteDay = { day: number; stops: Stop[] };

function daySummary({ day, stops }: RouteDay, today: number) {
  const first = stops.slice(0, 2).map(stop => [stop.time, stop.name].filter(Boolean).join(' ')).join(', ');
  const more = stops.length > 2 ? ` 외 ${stops.length - 2}곳` : '';
  return `${day}일차${day === today ? ' 오늘' : ''} 일정 보기 · ${first}${more}`;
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
        stops: group.steps.flatMap(({ place, startTime }) => {
          const name = place ? normalizeText(displayName(place)) : '';
          return name ? [{ name, time: startTime?.slice(0, 5) }] : [];
        }),
      })).filter(group => group.stops.length);
      setPreview({ id, days });
    }).catch(() => {
      // 미리보기를 받지 못해도 목록과 상세 진입은 그대로 둔다.
      if (!controller.signal.aborted) setPreview({ id, days: [] });
    });
    return () => controller.abort();
  }, [id]);
  return preview?.id === id ? preview?.days : undefined;
}

function Stops({ stops }: { stops: Stop[] }) {
  const [from, to] = stops;
  return (
    <>
      <span className={styles.stop}>{from.time && <time>{from.time}</time>}<span>{from.name}</span></span>
      {to && (
        <>
          <span className={styles.line} aria-hidden>
            <svg viewBox="0 0 380 40" preserveAspectRatio="none" fill="none">
              <path d="M0 30C43 29 66 9 113 17S200 45 217 14C226-4 194 0 200 14S245 24 284 19S344 9 380 10"
                stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            </svg>
          </span>
          <span className={styles.stop}>{to.time && <time>{to.time}</time>}<span>{to.name}</span></span>
          {stops.length > 2 && <span className={styles.moreStops}>외 {stops.length - 2}곳</span>}
          <span className={styles.compactCount}>외 {stops.length - 1}곳</span>
        </>
      )}
    </>
  );
}

export default function TripDayLinks({ id, days, today, city, startDate, title: tripTitle }: {
  id: number;
  days?: RouteDay[];
  today: number;
  city: string;
  startDate: string;
  title: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  // 목록만 받아도 날짜와 바로가기를 사용할 수 있다. 상세가 늦거나 실패해도 같은 공간을 유지한다.
  const current = days?.find(group => group.day === today) ?? days?.[0] ?? { day: today > 0 ? today : 1, stops: [] };
  const { day, stops } = current;
  const date = new Date(startDate);
  date.setUTCDate(date.getUTCDate() + day - 1);
  const label = `${shortDate(date.toISOString())} (${'일월화수목금토'[date.getUTCDay()]}) · ${day}일차`;
  const title = <strong>{day === today ? '오늘, ' : ''}{city}</strong>;

  return (
    <nav aria-label="날짜별 일정" className={styles.preview}>
      {days && days.length > 1 ? (
        <button type="button" className={styles.when} aria-expanded={expanded} aria-controls={listId}
          aria-label={expanded ? '접기' : `${label} · 전체 ${days.length}일 펼치기`}
          onClick={() => setExpanded(!expanded)}>
          <span>{label}<ChevronDown size={14} aria-hidden /></span>{title}
        </button>
      ) : <div className={styles.when}><span>{label}</span>{title}</div>}
      <Link href={ROUTES.tripDay(id, day)} prefetch={false} className={styles.dayLink} onPointerEnter={warmTrip} onFocus={warmTrip}
        aria-current={day === today ? 'date' : undefined} aria-label={stops.length ? daySummary(current, today) : `${city} ${label} 바로 열기`}>
        <span className={styles.stops} aria-busy={days === undefined}>
          {stops.length ? <Stops stops={stops} /> : <span className="truncate font-medium text-text-2">{tripTitle}</span>}
        </span>
        <span className={styles.visit}>일정 보기 <ArrowUpRight size={17} aria-hidden /></span>
      </Link>
      {days && days.length > 1 && (
        <div id={listId} className={styles.days} hidden={!expanded}>
          {days.filter(other => other !== current).map(other => (
            <Link key={other.day} href={ROUTES.tripDay(id, other.day)} prefetch={false} onPointerEnter={warmTrip} onFocus={warmTrip}
              aria-label={daySummary(other, today)}>
              <strong>{other.day}일차</strong>
              <span>{other.stops[0].name}</span>
              {other.stops[1] && <><ArrowRight size={14} aria-hidden /><span>{other.stops[1].name}</span></>}
              {other.stops.length > 2 && <small>외 {other.stops.length - 2}곳</small>}
              <ChevronRight size={16} aria-hidden />
            </Link>
          ))}
        </div>
      )}
    </nav>
  );
}
