import jejuHealing from '@/content/trips/jeju/2nights-3days-healing.json';

const start = new Date('2026-10-17T00:00:00+09:00');
const timeZone = 'Asia/Seoul';
const month = new Intl.DateTimeFormat('ko-KR', { timeZone, month: 'numeric' }).format(start);
const day = new Intl.DateTimeFormat('ko-KR', { timeZone, day: 'numeric' }).format(start);
const weekDay = new Intl.DateTimeFormat('ko-KR', { timeZone, weekday: 'short' }).format(start);
const routeNames = ['공항', '고기국수', '카페', '치유의 숲'];

// 공개 코스 첫날의 일부만 보여 주므로 합계도 표시한 구간으로 제한한다.
const route = jejuHealing.days[0].stops.slice(0, routeNames.length);
export const TRIP_PREVIEW = {
  sentence: `${month} ${day}부터 제주로 2박 3일, 숲과 정원 위주로 여유롭게`,
  date: `${start.toLocaleDateString('en-US', { timeZone, month: 'numeric', day: 'numeric' }).replace('/', '.')} (${weekDay})`,
  distance: route.reduce((total, stop) => total + (stop.move?.km ?? 0), 0).toFixed(1),
  steps: route.map(({ name, start, move }, index) => ({
    name,
    start,
    move,
    shortName: routeNames[index],
    nextMove: route[index + 1]?.move,
  })),
};
