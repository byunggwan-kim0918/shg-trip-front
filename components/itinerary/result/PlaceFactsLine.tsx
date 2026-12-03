import { DoorClosed, CalendarX, Phone, Globe, Ticket, Utensils, BookmarkCheck } from 'lucide-react';
import type { ItineraryStep } from '@/lib/types/itinerary';
import {
  closedDaysLabel, lastEntryLabel, placeCostLabel, regularMealLabel, reservationLabel,
} from '@/lib/itinerary/factLabels';
import FactChip from './FactChip';

/** 스텝 장소의 입장료·마지막 입장·휴무·예약·연락처. 값이 없는 항목은 그리지 않는다. */
export default function PlaceFactsLine({ step }: { step: ItineraryStep }) {
  const place = step.place;
  const facts = place?.facts ?? null;
  const cost = placeCostLabel(step);
  const entry = lastEntryLabel(facts);
  const closed = closedDaysLabel(facts);
  const meal = regularMealLabel(facts);
  const reservation = reservationLabel(facts);
  const website = place?.websiteUrl && /^https?:\/\//.test(place.websiteUrl) ? place.websiteUrl : null;
  if (!cost && !entry && !closed && !reservation && !meal && !website && !place?.phone) return null;

  return (
    <>
      {cost && <FactChip label={cost} icon={<Ticket size={10} className="shrink-0" aria-hidden="true" />} />}
      {entry && <FactChip label={entry} icon={<DoorClosed size={10} className="shrink-0" aria-hidden="true" />} />}
      {closed && <FactChip label={closed} icon={<CalendarX size={10} className="shrink-0" aria-hidden="true" />} />}
      {meal && <FactChip label={meal} icon={<Utensils size={10} className="shrink-0" aria-hidden="true" />} />}
      {reservation && <FactChip label={reservation} icon={<BookmarkCheck size={10} className="shrink-0" aria-hidden="true" />} />}
      {website && (
        <a
          href={website}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 text-accent-weak-fg hover:underline"
        >
          <Globe size={10} className="shrink-0" aria-hidden="true" />
          홈페이지
        </a>
      )}
      {place?.phone && (
        <a
          href={`tel:${place.phone.replace(/[^\d+]/g, '')}`}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 tabular-nums text-accent-weak-fg hover:underline"
        >
          <Phone size={10} className="shrink-0" aria-hidden="true" />
          {place.phone}
        </a>
      )}
    </>
  );
}
