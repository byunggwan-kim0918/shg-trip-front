import type { ItinerarySummary } from '@/lib/types/itinerary';
import { normalizeText } from './text';

// 입력기에 따라 한글이 자모 분리형으로 들어와 같은 글자가 일치하지 않는다.
export function toSearchTerm(query: string): string {
  return normalizeText(query).normalize('NFC').toLowerCase();
}

export function tripTagLabel(tag: string): string {
  return normalizeText(tag).replace(/^#+/, '').trim();
}

type SearchableTrip = Pick<ItinerarySummary, 'title' | 'destination' | 'startDate' | 'endDate' | 'tags'>;

// 12월에 출발해 1월에 돌아오는 일정은 두 달 모두에서 찾을 수 있다.
function matchesPeriod(trip: SearchableTrip, term: string) {
  const match = /^(?:(\d{4})년?\s*)?(?:(\d{1,2})월)?$/.exec(term);
  if (!match || !term) return false;
  const year = match[1];
  const month = Number(match[2]);
  if (!match[2]) return trip.startDate.slice(0, 4) <= year && year <= trip.endDate.slice(0, 4);
  if (month < 1 || month > 12) return false;
  const start = trip.startDate.slice(0, 7);
  const end = trip.endDate.slice(0, 7);
  const firstYear = Number(start.slice(0, 4)) + (month < Number(start.slice(5)) ? 1 : 0);
  const target = `${year ?? firstYear}-${String(month).padStart(2, '0')}`;
  return start <= target && target <= end;
}

export function matchesTripQuery(trip: SearchableTrip, term: string): boolean {
  const tags = (trip.tags ?? []).map(tag => toSearchTerm(tripTagLabel(tag ?? ''))).filter(Boolean);
  const fields = [toSearchTerm(trip.title ?? ''), toSearchTerm(trip.destination ?? ''), ...tags.map(tag => '#' + tag)];
  const words = term.replace(/(\d{4}년) (?=\d{1,2}월)/g, '$1').split(' ');
  return words.every(word => fields.some(field => field.includes(word)) || matchesPeriod(trip, word));
}
