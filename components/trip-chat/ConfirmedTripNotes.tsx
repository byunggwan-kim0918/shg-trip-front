import type { TripChatRow } from '@/lib/types/tripChat';

// 이전 버전에서 시작한 작업에는 slot이 없다.
export type TripNote = Pick<TripChatRow, 'label' | 'value' | 'notes'> & Partial<Pick<TripChatRow, 'slot'>>;

export default function ConfirmedTripNotes({ notes }: { notes: TripNote[] }) {
  if (!notes.length) return null;

  return (
    <section aria-label="여행 메모" className="min-w-0">
      <dl className="divide-y divide-divider">
        {notes.map(({ label, value, notes }, index) => (
          <div key={`${label}-${index}`} className="shg-turn-in grid grid-cols-[4.75rem_minmax(0,1fr)] gap-x-2 py-3">
            <dt className="text-sm leading-6 text-muted">{label}</dt>
            <dd className="text-[15px] font-medium leading-6 text-foreground [overflow-wrap:anywhere]">{value}</dd>
            {notes.map((note, noteIndex) => <dd key={noteIndex} className="col-span-full mt-1 text-sm leading-relaxed text-muted [overflow-wrap:anywhere]">{note}</dd>)}
          </div>
        ))}
      </dl>
    </section>
  );
}
