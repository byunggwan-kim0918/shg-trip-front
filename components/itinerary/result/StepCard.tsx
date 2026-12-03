'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Clock, MapPin, MapPinOff, Sparkles, Star, ChevronDown, ChevronUp } from 'lucide-react';
import type { AlternativeOption, ItineraryStep } from '@/lib/types/itinerary';
import { useItineraryStore } from '@/lib/stores/useItineraryStore';
import { getCategoryIcon } from '@/lib/constants/placeIcons';
import AlternativeList from './AlternativeList';
import PlaceFactsLine from './PlaceFactsLine';
import ImageCredit from '@/components/common/ImageCredit';
import PlaceFallbackArt from '@/components/common/PlaceFallbackArt';
import { proxyImageUrl } from '@/lib/utils/imageUrl';
import { formatOpeningHours } from '@/lib/utils/openingHours';
import { placeDescription } from '@/lib/utils/placeDescription';
import { displayName, originalName, originalNameLang } from '@/lib/utils/placeName';

// 숙소와 공항·역은 드나드는 시각이 예약·운행에 묶여 영업시간을 따지지 않는다.
const STAY_OR_HUB = /lodging|hotel|hostel|transport hub|airport|station|terminal/i;

interface StepCardProps {
  step: ItineraryStep;
  isExpanded: boolean;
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
  onToggleExpand,
  onClick,
  onSelectAlternative,
  readOnly = false,
  editMode = false,
}: StepCardProps) {
  const place = step.place;
  const [imgError, setImgError] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const imageUrl = proxyImageUrl(place?.imageUrl);

  // 대안 선택 시 같은 step.id로 place만 교체되면 StepCard 인스턴스가 재사용되어
  // 이전 이미지의 로드/에러 상태가 남는다. imageUrl이 바뀌면 상태를 초기화한다.
  // 서버 렌더 페이지(공유)는 하이드레이션 전에 사진이 다 받아져 onLoad가 오지 않아 완료 여부를 직접 본다.
  useEffect(() => {
    setImgError(false);
    const img = imgRef.current;
    setImgLoaded(Boolean(img?.complete && img.naturalWidth > 0));
  }, [imageUrl]);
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
  const rating = place?.rating;

  const timeRange = [step.startTime, step.endTime].filter(Boolean).join(' - ');
  const booking = step.reservation;
  const earliest = booking?.earliestStart.slice(0, 5);
  const latest = booking?.latestStart?.slice(0, 5);


  return (
    <div
      /* 배경이 없으면 스톱과 아래 이동 정보의 간격이 다음 스톱과의 간격과 같아져
         이동 정보가 어느 스톱에 속하는지 읽히지 않는다. */
      className={`relative rounded-[10px] px-3.5 py-3 transition-colors ${editMode ? 'cursor-default' : 'cursor-pointer'} ${
        isExpanded ? 'bg-accent-soft' : 'bg-card-bg hover:bg-surface-hover'
      }`}
      data-step-id={step.id}
      onClick={editMode ? undefined : onClick}
      role={editMode ? undefined : 'button'}
      tabIndex={editMode ? undefined : 0}
      onKeyDown={editMode ? undefined : (e) => e.key === 'Enter' && onClick()}
    >
      {/* 카드 박스가 없어 선택 표시는 테두리가 아니라 왼쪽 띠로 한다. */}
      {isExpanded && <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-accent" aria-hidden="true" />}

      <div className="flex gap-3">
        <div className="min-w-0 flex-1">
          {/* 시각을 제목과 같은 줄에 두면 세로로 훑인다. */}
          <div className="flex items-baseline gap-2">
            {step.startTime && (
              <span className="shrink-0 text-[13px] font-extrabold tabular-nums text-accent-weak-fg">{step.startTime}</span>
            )}
            {IconComponent && React.createElement(IconComponent, { size: 14, className: 'shrink-0 translate-y-[2px] text-muted', 'aria-hidden': 'true' })}
            <h3 className="min-w-0 truncate text-[15px] font-bold text-foreground">
              {place ? displayName(place) : '장소 정보 없음'}
            </h3>
            {rating != null && (
              <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-bold tabular-nums text-muted">
                <Star size={9} className="fill-current" aria-hidden="true" />{rating}
              </span>
            )}
          </div>
          {place && original && (
            <p lang={originalNameLang(place)} className="truncate text-xs text-muted-2">{original}</p>
          )}

          {hasStory ? (
            <p className="mt-1 line-clamp-2 max-w-[560px] text-[13px] leading-[1.55] text-text-2">{step.notes}</p>
          ) : storyPending ? (
            <p className="mt-1 flex items-center gap-1.5 text-xs italic text-muted-2 animate-pulse">
              <Sparkles size={11} aria-hidden="true" /> 가이드 스토리를 작성하고 있어요…
            </p>
          ) : introPending ? (
            <p className="mt-1 flex items-center gap-1.5 text-xs italic text-muted-2 animate-pulse">
              <Sparkles size={11} aria-hidden="true" /> 장소 소개를 준비하고 있어요…
            </p>
          ) : placeIntro ? (
            <p className="mt-1 line-clamp-2 max-w-[560px] text-[13px] leading-[1.55] text-text-2">{placeIntro}</p>
          ) : null}

          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-2">
            {timeRange && <span className="tabular-nums">{timeRange}</span>}
            {booking && (
              <span className="font-semibold tabular-nums text-accent-weak-fg">
                {latest && latest !== earliest ? `예약 시작 가능 ${earliest}–${latest}` : `고정 예약 ${earliest}`}
              </span>
            )}
            {place?.openingHours ? (
              <span className="inline-flex items-center gap-1 tabular-nums" title={place.openingHours}>
                <Clock size={10} className="shrink-0" aria-hidden="true" />
                {formatOpeningHours(place.openingHours)}
                {!place.hoursConfirmed && <span className="text-warn-fg">· 미확인</span>}
              </span>
            ) : place && !STAY_OR_HUB.test(place.category) && (
              <span className="inline-flex items-center gap-1 text-warn-fg" title="공식 영업시간 정보가 없어요. 가기 전에 확인해 주세요.">
                <Clock size={10} className="shrink-0" aria-hidden="true" />
                영업시간 미확인
              </span>
            )}
            <PlaceFactsLine step={step} />
            {place?.address && (
              <span className="inline-flex min-w-0 max-w-full items-center gap-1" title={place.address}>
                <MapPin size={10} className="shrink-0" aria-hidden="true" />
                <span className="truncate">{place.address}</span>
              </span>
            )}
            {!readOnly && !editMode && step.alternatives.length > 0 && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onToggleExpand(); }}
                className="inline-flex items-center gap-0.5 text-xs font-bold text-accent-weak-fg hover:underline"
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
              {' · '}식당·비용 미확인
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

        {/* 사진이 없을 때 빈 블록으로 채우면 정보 없는 면이 리스트를 지배한다.
            불러오기에 실패한 사진은 자리를 비우면 행 높이가 뒤늦게 줄어 분류 그림으로 채운다. */}
        {imageUrl && (
          <div className="relative h-[72px] w-[72px] shrink-0 overflow-hidden rounded-[10px]">
            {imgError ? (
              <PlaceFallbackArt category={place?.category} className="h-full w-full" />
            ) : (
              <>
                {!imgLoaded && <div className="absolute inset-0 animate-pulse bg-surface-3" />}
                <img
                  ref={imgRef}
                  src={imageUrl}
                  alt={place ? displayName(place) : '장소 사진'}
                  className={`h-full w-full object-cover transition-opacity duration-500 ${imgLoaded ? 'opacity-100' : 'opacity-0'}`}
                  loading="lazy"
                  onLoad={() => setImgLoaded(true)}
                  onError={() => setImgError(true)}
                />
                {imgLoaded && (
                  <ImageCredit
                    credit={place?.imageCredit}
                    license={place?.imageLicense}
                    sourceUrl={place?.imageSourceUrl}
                    className="bottom-1.5 right-1.5"
                  />
                )}
              </>
            )}
          </div>
        )}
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
