import { normalizeText } from './text';

// 입력기에 따라 한글이 자모 분리형으로 들어와 같은 글자가 일치하지 않는다.
export function toSearchTerm(query: string): string {
  return normalizeText(query).normalize('NFC').toLowerCase();
}

export function matchesTripQuery(trip: { title: string | null; destination: string }, term: string): boolean {
  return [trip.title, trip.destination].some((value) => toSearchTerm(value ?? '').includes(term));
}
