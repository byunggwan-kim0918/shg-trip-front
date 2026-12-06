import type { ItineraryStep } from '@/lib/types/itinerary';

type Point = [number, number];

// Valhalla의 polyline6은 위도와 경도 차이를 1/1,000,000도 단위로 기록한다.
export function decodeRoadPath(encoded: string): Point[] {
  if (!encoded || encoded.length > 131072) return [];
  let cursor = 0;
  function delta() {
    let value = 0;
    for (let shift = 0; shift <= 25 && cursor < encoded.length; shift += 5) {
      const b = encoded.charCodeAt(cursor++) - 63;
      if (b < 0 || b > 63) return NaN;
      value |= (b & 31) << shift;
      if (b < 32) return (value & 1) ? ~(value >>> 1) : value >>> 1;
    }
    return NaN;
  }
  const points: Point[] = [];
  let lat = 0, lon = 0;
  while (cursor < encoded.length) {
    lat += delta();
    lon += delta();
    if (!(Math.abs(lat) <= 90e6 && Math.abs(lon) <= 180e6)) return [];
    points.push([lat / 1e6, lon / 1e6]);
  }
  return points.length >= 2 ? points : [];
}

export function roadPath(from: ItineraryStep, to: ItineraryStep): Point[] {
  const r = to.transportationRoute;
  if (!from.place || !to.place || from.dayNumber !== to.dayNumber ||
      r?.status !== 'FOUND' || r.basis !== 'ROAD_NETWORK' || r.unreachable ||
      r.fromPlaceId !== from.place.id || r.toPlaceId !== to.place.id || r.legs.length !== 1) return [];
  const leg = r.legs[0];
  const mode = to.transportationMode === 'DRIVE' ? 'CAR' : to.transportationMode;
  if (!leg.polyline6 || leg.mode !== mode || !['CAR', 'WALK', 'TAXI'].includes(leg.mode)) return [];
  return decodeRoadPath(leg.polyline6);
}
