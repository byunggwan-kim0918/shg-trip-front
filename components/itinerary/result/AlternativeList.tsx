import type { AlternativeOption, ItineraryStep } from '@/lib/types/itinerary';
import AlternativeCard from './AlternativeCard';

interface AlternativeListProps {
  step: ItineraryStep;
  currentPlaceId: number | null;
  onSelect: (alternative: AlternativeOption) => void;
}

export default function AlternativeList({ step, currentPlaceId, onSelect }: AlternativeListProps) {
  return (
    <div className="mt-3 rounded-xl bg-card-bg p-1" onClick={e => e.stopPropagation()}>
      <p className="px-2.5 pb-0.5 pt-2 text-[13px] font-semibold text-muted">이 시간대 대안</p>
      <div className="grid min-w-0 grid-cols-1">
        {step.alternatives.map((alt) => (
          <AlternativeCard
            key={alt.id}
            alternative={alt}
            isSelected={currentPlaceId === alt.place.id}
            onSelect={() => onSelect(alt)}
          />
        ))}
      </div>
    </div>
  );
}
