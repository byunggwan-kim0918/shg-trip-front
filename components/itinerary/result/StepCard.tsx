'use client';

import React from 'react';
import { Clock, MapPin, MapPinOff, Star, ChevronDown, ChevronUp } from 'lucide-react';
import type { AlternativeOption, ItineraryStep } from '@/lib/types/itinerary';
import { useItineraryStore } from '@/lib/stores/useItineraryStore';
import { getCategoryIcon } from '@/lib/constants/placeIcons';
import AlternativeList from './AlternativeList';
import styles from './timeline.module.css';
import PlaceFactsLine from './PlaceFactsLine';
import PlacePhotoButton from '@/components/common/PlacePhotoButton';
import { formatOpeningHours } from '@/lib/utils/openingHours';
import { placeDescription } from '@/lib/utils/placeDescription';
import { displayName, originalName, originalNameLang } from '@/lib/utils/placeName';

interface StepCardProps {
  step: ItineraryStep;
  isExpanded: boolean;
  compact?: boolean;
  isSelected?: boolean;
  onToggleExpand: () => void;
  onClick: () => void;
  onSelectAlternative?: (alternative: AlternativeOption) => void;
  /** 공유 공개 뷰. 대안 버튼을 숨기고 store를 구독하지 않는다. */
  readOnly?: boolean;
  /** 드래그와 충돌하지 않게 카드 클릭·대안 버튼을 끈다. */
  editMode?: boolean;
}

export default function StepCard({
  step,
  isExpanded,
  compact = false,
  isSelected = false,
  onToggleExpand,
  onClick,
  onSelectAlternative,
  readOnly = false,
  editMode = false,
}: StepCardProps) {
  const place = step.place;
  const IconComponent = place ? getCategoryIcon(place.category) : null;
  const original = place ? originalName(place) : null;
  // 공유 뷰(readOnly)는 store에 의존하지 않아 storyPending을 항상 false로 본다.
  const storyPendingFromStore = useItineraryStore((s) => s.storyPending);
  const storyPending = readOnly ? false : storyPendingFromStore;
  const hasStory = !!step.notes && step.notes.trim().length > 0;
  // 서버가 한 줄 설명을 주지 않는 숙소·교통 거점은 소개가 홍보 문구이거나 국제선 기준이라 보이지 않게 한다.
  const placeIntro = step.placeNote ? (placeDescription(place) ?? step.placeNote) : null;
  const enrichingIds = useItineraryStore((s) => s.currentItinerary?.enrichingPlaceIds);
  // 보강 전 장소의 한 줄 설명은 종류 이름뿐이라, 소개가 곧 채워질 동안 그것으로 대신하지 않는다.
  const introPending = !readOnly && !!place && !!step.placeNote && !placeDescription(place)
    && !!enrichingIds?.includes(place.id);
  const missingCoords = !!place && (place.latitude == null || place.longitude == null
    || (place.latitude === 0 && place.longitude === 0));
  const secondaryAddress = original || /[ぁ-ヿ一-鿿]/u.test(place?.address ?? '');
  const rating = place?.rating;
  const name = place ? displayName(place) : '장소 정보 없음';

  const showRange = compact && !editMode;
  const { startTime: start, endTime: end } = step;
  const timeRange = [start, end].filter(Boolean).join(' - ');
  const booking = step.reservation;
  const earliest = booking?.earliestStart.slice(0, 5);
  const latest = booking?.latestStart?.slice(0, 5);

  return (
    <div
      /* 배경이 없으면 스톱과 아래 이동 정보의 간격이 다음 스톱과의 간격과 같아져
         이동 정보가 어느 스톱에 속하는지 읽히지 않는다. */
      className={`relative rounded-[10px] transition-colors ${editMode ? '' : 'cursor-pointer'} ${
        showRange ? styles.visit : compact ? 'px-2.5 py-2.5' : 'px-3.5 py-3'
      } ${isExpanded ? 'bg-accent-soft' : isSelected && showRange ? 'bg-accent-soft' : 'bg-card-bg hover:bg-surface-hover'}`}
      data-step-id={step.id}
      onClick={editMode ? undefined : onClick}
      role={editMode || compact ? undefined : 'button'}
      tabIndex={editMode ? undefined : compact ? -1 : 0}
      onKeyDown={editMode || compact ? undefined : (event) => {
        if (event.target !== event.currentTarget || !['Enter', ' '].includes(event.key)) return;
        event.preventDefault();
        onClick();
      }}
    >
      {/* 카드 박스가 없어 선택 표시는 테두리가 아니라 왼쪽 띠로 한다. */}
      {isExpanded && !compact && <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-accent" aria-hidden="true" />}

      <div className={showRange ? styles.visitBody : compact ? 'flex items-start gap-2 sm:gap-3' : 'flex gap-3'}>
        <div className="min-w-0 flex-1">
          {compact && !showRange && timeRange && (
            <p className="mb-0.5 text-xs font-bold tabular-nums text-accent-weak-fg">{timeRange}</p>
          )}
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            {showRange && (start || end) && (
              <span className={styles.time}>
                {start && <span className="font-semibold text-accent">{start}</span>}
                {start && end && <span aria-hidden>–</span>}
                {end && <span>{end}</span>}
              </span>
            )}
            {!compact && start && (
              <span className="shrink-0 text-[13px] font-extrabold tabular-nums text-accent-weak-fg">{start}</span>
            )}
            {!compact && IconComponent && React.createElement(IconComponent, { size: 14, className: 'shrink-0 translate-y-[2px] text-muted', 'aria-hidden': 'true' })}
            <h3 className={`min-w-0 text-foreground ${compact ? 'text-base font-[640] leading-snug [overflow-wrap:anywhere]' : 'truncate text-[15px] font-bold'}`}>
              {compact && !editMode ? (
                <button type="button" aria-pressed={isSelected} className="text-left hover:text-accent">{name}</button>
              ) : name}
            </h3>
            {rating != null && (
              <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-bold tabular-nums text-muted">
                <Star size={9} className="fill-current" aria-hidden="true" />{rating}
              </span>
            )}
          </div>
          {place && original && (!compact || isSelected || editMode) && (
            <p lang={originalNameLang(place)} className="truncate text-xs text-muted-2">{original}</p>
          )}

          {hasStory ? (
            <p className="mt-1 max-w-[560px] text-sm leading-relaxed text-text-2 [overflow-wrap:anywhere] data-[clamp=true]:line-clamp-2" data-clamp={compact && !isSelected && !editMode}>{step.notes}</p>
          ) : storyPending ? (
            <p className="mt-1 text-[13px] text-muted">
              여행 메모 불러오는 중
            </p>
          ) : introPending ? (
            <p className="mt-1 text-[13px] text-muted">
              장소 정보 불러오는 중
            </p>
          ) : placeIntro ? (
            <p className="mt-1 max-w-[560px] text-sm leading-relaxed text-text-2 [overflow-wrap:anywhere] data-[clamp=true]:line-clamp-2" data-clamp={compact && !isSelected && !editMode}>{placeIntro}</p>
          ) : null}

          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-muted empty:hidden">
            {!compact && timeRange && <span className="tabular-nums">{timeRange}</span>}
            {booking && (
              <span className="font-semibold tabular-nums text-accent-weak-fg">
                {latest && latest !== earliest ? `예약 시작 가능 ${earliest}–${latest}` : `고정 예약 ${earliest}`}
              </span>
            )}
            {place?.openingHours && (
              <span className="inline-flex items-center gap-1 tabular-nums" title={place.openingHours}>
                <Clock size={13} className="shrink-0" aria-hidden="true" />
                {formatOpeningHours(place.openingHours)}
                {!place.hoursConfirmed && ' (참고)'}
              </span>
            )}
            <PlaceFactsLine step={step} />
            {place?.address && (!compact || isSelected || editMode || !secondaryAddress) && (
              <span className="inline-flex min-w-0 max-w-full items-center gap-1 text-xs" title={place.address}>
                <MapPin size={13} className="shrink-0" aria-hidden="true" />
                <span className={isSelected ? 'break-all' : 'truncate'}>{place.address}</span>
              </span>
            )}
            {!readOnly && !editMode && step.alternatives.length > 0 && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onToggleExpand(); }}
                aria-expanded={isExpanded}
                className="inline-flex min-h-8 -my-1 items-center gap-1 rounded-md px-1.5 font-semibold text-accent bg-accent-soft hover:underline pointer-coarse:min-h-11 pointer-coarse:my-0"
              >
                {isExpanded ? (
                  <>대안 접기 <ChevronUp size={12} aria-hidden="true" /></>
                ) : (
                  <>대안 {step.alternatives.length}개 <ChevronDown size={12} aria-hidden="true" /></>
                )}
              </button>
            )}
          </div>

          {step.mealBreaks?.map((meal) => (
            <p key={meal.meal} className="mt-1 text-xs leading-relaxed text-text-2">
              <span className="font-semibold tabular-nums">
                {meal.startTime}–{meal.endTime} {meal.meal === 'LUNCH' ? '점심' : '저녁'}
              </span>
              {' · '}{meal.setting === 'INSIDE_FACILITY' ? '시설 안' : `${meal.location} 환승 대기`}
            </p>
          ))}

          {step.userNotes && step.userNotes.trim().length > 0 && (
            <p className="mt-1.5 rounded-lg bg-surface-3 px-2 py-1 text-xs text-text-2">{step.userNotes}</p>
          )}

          {missingCoords && (
            <span className="mt-1.5 inline-flex items-center gap-1 text-xs text-warn-fg">
              <MapPinOff size={11} aria-hidden="true" /> 지도 표시 불가 (위치 정보 없음)
            </span>
          )}
        </div>

        {place && <PlacePhotoButton place={place} readOnly={readOnly} compact={compact} />}
      </div>

      {isExpanded && onSelectAlternative && (
        <AlternativeList
          step={step}
          currentPlaceId={place?.id ?? null}
          onSelect={onSelectAlternative}
        />
      )}
    </div>
  );
}
