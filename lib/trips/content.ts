import fs from 'node:fs';
import path from 'node:path';
import type { CuratedStop, CuratedTrip, CuratedTripDetail } from './types';

const CONTENT_DIR = path.join(process.cwd(), 'content', 'trips');
const DETAIL_DIR = path.join(process.cwd(), 'content', 'trip-details');

export const SITE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://myshgtrip.com';

export const TRANSPORT_LABEL: Record<string, string> = { car: '렌터카', transit: '대중교통', walk: '도보' };

// 디렉터리에서 읽은 파일명만 사용한다. URL 매개변수로 경로를 만들지 않는다.
function readTrip(region: string, file: string): CuratedTrip {
  const source = fs.readFileSync(path.join(CONTENT_DIR, region, file), 'utf8');
  const detailPath = path.join(DETAIL_DIR, region, file);
  const detail: CuratedTripDetail | undefined = fs.existsSync(detailPath)
    ? JSON.parse(fs.readFileSync(detailPath, 'utf8')) : undefined;
  const trip: CuratedTrip = { ...JSON.parse(source), ...detail };
  const spacing = (value: string) => value.replace(/(\d+박)(\d+일)/g, '$1 $2');
  return {
    ...trip,
    title: spacing(trip.title),
    themeLabel: spacing(trip.themeLabel),
    summary: spacing(trip.summary),
    recommendedFor: trip.recommendedFor.map(spacing),
  };
}

export function getAllTrips(): CuratedTrip[] {
  if (!fs.existsSync(CONTENT_DIR)) return [];
  return fs
    .readdirSync(CONTENT_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .flatMap((d) =>
      fs
        .readdirSync(path.join(CONTENT_DIR, d.name))
        .filter((f) => f.endsWith('.json'))
        .map((f) => readTrip(d.name, f)),
    )
    .sort((a, b) => a.region.localeCompare(b.region) || a.nights - b.nights || a.slug.localeCompare(b.slug));
}

export function getTripsByRegion(region: string): CuratedTrip[] {
  return getAllTrips().filter((t) => t.region === region);
}

export function getTripDetail(region: string, slug: string): CuratedTrip | undefined {
  return getAllTrips().find(t => t.region === region && t.slug === slug);
}

export function periodLabel(nights: number): string {
  return nights === 0 ? '당일치기' : `${nights}박 ${nights + 1}일`;
}

export function tripPrice(trip: CuratedTrip, amount: number | null) {
  if (amount == null) return '비용 정보 없음';
  return amount.toLocaleString('ko-KR') + (trip.verification?.currency === 'JPY' ? '엔' : '원');
}

// 일부 비용만 확인된 경우 표시된 금액의 합이다. 전부 미상인 날은 무료가 아니다.
export function knownCost(stops: CuratedStop[]) {
  return stops.some(s => s.cost != null) ? stops.reduce((sum, s) => sum + (s.cost ?? 0), 0) : null;
}

export function tripStats(trip: CuratedTrip) {
  const stops = trip.days.flatMap((d) => d.stops);
  const km = stops.reduce((sum, s) => sum + (s.move?.km ?? 0), 0);
  const cost = knownCost(stops);
  const hasUnknownLeg = trip.days.some((day) => day.stops.slice(1).some((stop) => !stop.move));
  const needsReview = !trip.verification && ['seoul', 'busan'].includes(trip.region);
  return { stopCount: stops.length, totalKm: Math.round(km), totalCost: cost, hasUnknownLeg, needsReview };
}
