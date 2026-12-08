import type { TransportType } from '@/lib/types/itinerary';

export function formatBudget(value: number): string {
  return Math.floor(value).toLocaleString('ko-KR');
}

/** 60분 미만은 "N분", 정시는 "N시간", 그 외는 "X시간 Y분". */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}분`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`;
}

/** 추정 시간은 10분 단위로 보인다. 5분 미만은 0분이 되지 않게 5분으로 둔다. */
export function roundMinutes(minutes: number): number {
  if (minutes <= 0) return minutes;
  return minutes < 5 ? 5 : Math.round(minutes / 10) * 10;
}

/** "HH:mm"을 10분 단위로 반올림한다. 형식이 다르면 그대로 둔다. */
export function roundClock(time: string): string {
  const match = time.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return time;
  // 23:55 이후를 올리면 "24:00"이 된다.
  const total = Math.min(Math.round((Number(match[1]) * 60 + Number(match[2])) / 10) * 10, 23 * 60 + 50);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

// 공개 코스 콘텐츠의 장소 종류는 한국어 한 단어다.
const TRANSPORT_HUB = /transport hub|airport|station|terminal|^(공항|역|터미널|선착장|항구)$/i;

/** 스텝의 시작·종료 시각 표시. 예약과 공항·역 시각은 반올림하면 늦거나 어긋나므로 그대로 둔다. */
export function stepTimes(step: {
  startTime: string | null; endTime: string | null;
  reservation?: object | null; place?: { category: string | null } | null;
}) {
  const exact = step.reservation != null || TRANSPORT_HUB.test(step.place?.category ?? '');
  const show = (time: string | null) => (time && !exact ? roundClock(time) : time);
  return { start: show(step.startTime), end: show(step.endTime) };
}

/** 하루 안 구간(도로 km)이 이보다 길면 좌표가 틀렸을 가능성이 커 경고한다. 백엔드가 이동을 비우는 직선 200km보다 낮게 잡는다. */
export const UNREALISTIC_LEG_KM = 150;

/** 열차·비행기·차로 도시를 옮기는 구간은 수백 km가 정상이다. */
export function isIntercityMode(mode: TransportType | null | undefined): boolean {
  return mode === 'TRAIN' || mode === 'FLIGHT' || mode === 'DRIVE';
}

export function isUnrealisticLeg(mode: TransportType | null | undefined, distanceKm: number | null | undefined): boolean {
  return distanceKm != null && distanceKm > UNREALISTIC_LEG_KM && !isIntercityMode(mode);
}
