import type { TripChatRow, TripChatSlot } from '@/lib/types/tripChat';
import type { PlanPlaces } from '@/lib/trips/planPlaces';
import { placeAliases } from '@/lib/trips/landmarks';

type DraftEntry = { slot: TripChatSlot; label: string; value: string; date?: string; time?: string };

// SummaryBuilder의 예약 표기만 나눈다. 사용자가 말한 '저녁'이나 '두 시간'을 시각으로 추측하지 않는다.
function anchorEntry(part: string, label: string): DraftEntry {
  const entry = { slot: 'ANCHORS' as const, label, value: part };
  const match = part.match(/^(예약|숙박|숙소 예약|꼭 갈 곳): (.*)$/);
  if (!match) return entry;
  const [, kind, content] = match;
  entry.label = kind;
  entry.value = content;
  if (kind !== '예약') return entry;
  const stamp = content.match(/\s(?:(\d{1,2}\/\d{1,2})\s+)?((?:[01]?\d|2[0-3]):[0-5]\d(?:–(?:[01]?\d|2[0-3]):[0-5]\d)?)$/);
  if (!stamp) return entry;
  return { ...entry, value: content.slice(0, stamp.index), date: stamp[1], time: stamp[2] };
}

function locate(name: string, rows: TripChatRow[], places: PlanPlaces) {
  if (!Object.hasOwn(places, name)) return [];
  let text = rows.filter(row => ['ANCHORS', 'CITY', 'MOOD'].includes(row.slot))
    .map(row => row.value).join(' · ').replaceAll(' ', '');
  // 신해운대역 한 곳을 해운대역과 중복 표시하지 않는다.
  return places[name].map(place => ({ place, key: (placeAliases[place.name] ?? place.name).replaceAll(' ', '') }))
    .sort((a, b) => b.key.length - a.key.length)
    .flatMap(({ place, key }) => {
      const index = text.indexOf(key);
      if (index < 0) return [];
      const after = text.slice(index + key.length);
      text = text.replaceAll(key, ' '.repeat(key.length));
      if (/^(?:은|는|을|를)?(?:빼|제외|말고|안가)/.test(after)) return [];
      return [{ place, index }];
    })
    .sort((a, b) => a.index - b.index).map(item => item.place);
}

export function buildPlanDraft(rows: TripChatRow[], places: PlanPlaces) {
  const city = rows.find(row => row.slot === 'CITY')?.value ?? '';
  const name = city.split(' (')[0];
  const dates = rows.find(row => row.slot === 'DATES');
  const entries = rows.flatMap<DraftEntry>(({ slot, label, value }) => {
    if (slot === 'CITY' || slot === 'DATES') return [];
    if (slot === 'ANCHORS') return value.split(' · ').map(part => anchorEntry(part, label));
    return [{ slot, label, value }];
  });
  const meta = entries.filter(entry => entry.slot === 'COMPANY' || entry.slot === 'TRANSPORT');
  const stops = entries.filter(entry => !meta.includes(entry));
  return { city, name, dates, meta, stops, pins: locate(name, rows, places) };
}
