/** 백엔드에 상태 필터 파라미터가 없어 표시 상태(여행 중/초안/완료/예정)와 필터 탭을 프론트에서 계산한다. */

export type TripDisplayStatus = 'ongoing' | 'draft' | 'done' | 'upcoming';

export type TripFilter = 'all' | 'upcoming' | 'ongoing' | 'done';

interface DatedTrip {
  status: string; // ItineraryStatus: DRAFT | FINALIZED | ARCHIVED
  startDate: string;
  endDate: string;
}

const DAY_MS = 1000 * 60 * 60 * 24;

// 서버의 YYYY-MM-DD는 시각이 없다. 현지 오늘도 같은 기준으로 비교해 시차나 서머타임으로 날짜가 바뀌지 않게 한다.
function calendarDay(date: Date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

/** 오늘 자정 기준 startDate까지 남은 일수 (음수면 지남). */
export function daysUntil(startDate: string, now: Date = new Date()): number {
  return (Date.parse(startDate) - calendarDay(now)) / DAY_MS;
}

/** 당일 포함 일수(N박 M일의 M). */
export function tripDays(startDate: string, endDate: string): number {
  return (Date.parse(endDate) - Date.parse(startDate)) / DAY_MS + 1;
}

/** "N박 M일" 라벨. 당일치기는 "당일". */
export function nightsLabel(startDate: string, endDate: string): string {
  const days = tripDays(startDate, endDate);
  if (days <= 1) return '당일';
  return `${days - 1}박 ${days}일`;
}

/** "M.D" 짧은 날짜. */
export function shortDate(dateStr: string): string {
  const d = new Date(dateStr);
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()}`;
}

/** "M.D - M.D". en-dash는 ai-tells §9.G에서 구분자로 쓰지 않는다. */
export function dateRange(startDate: string, endDate: string): string {
  return `${shortDate(startDate)} - ${shortDate(endDate)}`;
}

/** 확정 여부와 무관하게 날짜로만 본 상태. 필터와 "가장 가까운 여행"은 초안도 날짜로 고른다. */
export function dateStatus(trip: DatedTrip, now: Date = new Date()): Exclude<TripDisplayStatus, 'draft'> {
  const today = calendarDay(now);
  const start = Date.parse(trip.startDate);
  const end = Date.parse(trip.endDate);
  if (today < start) return 'upcoming';
  if (today > end) return 'done';
  return 'ongoing';
}

/** 상태별 라벨/색 토큰(CSS 변수명). 점·칩·텍스트에 공통 사용. */
export const STATUS_META: Record<
  TripDisplayStatus,
  { label: string; dotVar: string; bgVar: string; fgVar: string }
> = {
  ongoing: { label: '여행 중', dotVar: 'var(--status-ongoing)', bgVar: 'var(--status-ongoing-bg)', fgVar: 'var(--status-ongoing)' },
  draft: { label: '계획 중', dotVar: 'var(--status-draft)', bgVar: 'var(--status-draft-bg)', fgVar: 'var(--status-draft)' },
  done: { label: '완료', dotVar: 'var(--status-done)', bgVar: 'var(--status-done-bg)', fgVar: 'var(--status-done)' },
  upcoming: { label: '예정', dotVar: 'var(--status-upcoming)', bgVar: 'var(--status-upcoming-bg)', fgVar: 'var(--status-upcoming)' },
};

export const FILTER_TABS: Array<{ key: TripFilter; label: string }> = [
  { key: 'all', label: '전체' },
  { key: 'upcoming', label: '예정' },
  { key: 'ongoing', label: '여행 중' },
  { key: 'done', label: '완료' },
];
