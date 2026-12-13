import { ChevronLeft, ChevronRight, X, Star, ArrowUpRight } from 'lucide-react';
import PlacePhotoButton from '@/components/common/PlacePhotoButton';
import type { ItineraryStep } from '@/lib/types/itinerary';
import { placeCostLabel } from '@/lib/itinerary/factLabels';
import { displayName, originalName, originalNameLang } from '@/lib/utils/placeName';
import { placeCategoryLabel } from '@/lib/utils/placeCategory';
import styles from './mapStop.module.css';

interface Props {
  step: ItineraryStep;
  number: number;
  previous?: ItineraryStep;
  next?: ItineraryStep;
  readOnly?: boolean;
  onClose: () => void;
  onSelect: (stepId: number) => void;
  onShowAlternatives?: (stepId: number) => void;
}

export default function MapStopDetail({ step, number, previous, next, readOnly, onClose, onSelect, onShowAlternatives }: Props) {
  const { place } = step;
  if (!place) return null;
  const name = displayName(place);
  const original = originalName(place);
  const cost = placeCostLabel(step);
  const category = placeCategoryLabel(place.category);
  const time = [step.startTime, step.endTime].filter(Boolean).join(' – ');

  return (
    <section data-map-detail aria-label="지도에서 선택한 장소" className={styles.sheet}>
      <button type="button" className={styles.close} aria-label="장소 정보 닫기" onClick={onClose}>
        <X size={17} aria-hidden />
      </button>
      <div className={styles.body}>
        <PlacePhotoButton place={place} compact readOnly={readOnly} />
        <div className={styles.content} aria-live="polite" aria-atomic>
          <div className={styles.when}>{step.dayNumber}일차 · {number}번째{time && '　' + time}</div>
          <h3>{name}</h3>
          {original && <p lang={originalNameLang(place)}>{original}</p>}
          {place.address && <p>{place.address}</p>}
        </div>
      </div>
      <div className={styles.footer}>
        <div className={styles.facts}>
          {category && <span>{category}</span>}
          {place.rating != null && <span><Star size={12} fill="currentColor" aria-label="평점" />{place.rating}</span>}
          {cost && <span title={cost.hint}>{cost.text}</span>}
          {onShowAlternatives && step.alternatives.length > 0 && (
            <button type="button" onClick={() => onShowAlternatives(step.id)} className={styles.alternatives}>
              대안 보기 <ArrowUpRight size={14} aria-hidden />
            </button>
          )}
        </div>
        {(previous || next) && (
          <div role="group" aria-label="지도에 표시된 장소 이동" className={styles.pager}>
            <button type="button" aria-label="이전 장소" disabled={!previous}
              title={previous?.place ? displayName(previous.place) : undefined}
              onClick={() => previous && onSelect(previous.id)}>
              <ChevronLeft size={18} aria-hidden />
            </button>
            <button type="button" aria-label="다음 장소" disabled={!next}
              title={next?.place ? displayName(next.place) : undefined}
              onClick={() => next && onSelect(next.id)}>
              <ChevronRight size={18} aria-hidden />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
