import { getAllTrips } from './content';
import { getRegion } from './regions';
import { gwangalli } from './landmarks';
import { displayName } from '@/lib/utils/placeName';

export type PlanPlace = { name: string; lat: number; lng: number };
export type PlanPlaces = Record<string, PlanPlace[]>;

// 대화 응답에는 좌표가 없어 공개 일정에서 도시별로 이름이 일치하는 장소만 표시한다.
export function getPlanPlaces(): PlanPlaces {
  const cities = new Map<string, Map<string, PlanPlace>>();
  for (const trip of getAllTrips()) {
    const city = getRegion(trip.region)?.name;
    if (!city) continue;
    const entries = cities.get(city) ?? new Map<string, PlanPlace>();
    cities.set(city, entries);
    for (const day of trip.days) {
      for (const stop of day.stops) {
        if (stop.lat == null || stop.lng == null) continue;
        const name = displayName(stop).split(/ [([]/)[0].replace(new RegExp('^' + city + ' '), '');
        if (name.length < 3 || !/[가-힣]/.test(name)) continue;
        entries.set(name, { name, lat: stop.lat, lng: stop.lng });
      }
    }
  }
  cities.get('부산')?.set(gwangalli.name, gwangalli);
  return Object.fromEntries(Array.from(cities, ([city, places]) => [city, Array.from(places.values())]));
}
