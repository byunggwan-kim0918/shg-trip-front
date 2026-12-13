'use client';

import { useState } from 'react';
import { ChevronRight, Star } from 'lucide-react';
import type { AlternativeOption } from '@/lib/types/itinerary';
import { placeCostLabel } from '@/lib/itinerary/factLabels';
import { proxyImageUrl } from '@/lib/utils/imageUrl';
import { displayName, originalName, originalNameLang } from '@/lib/utils/placeName';
import ImageCredit from '@/components/common/ImageCredit';

interface AlternativeCardProps {
  alternative: AlternativeOption;
  isSelected: boolean;
  onSelect: () => void;
}

export default function AlternativeCard({ alternative, isSelected, onSelect }: AlternativeCardProps) {
  const { place } = alternative;
  const cost = placeCostLabel(alternative);
  const title = displayName(place);
  const original = originalName(place);
  const img = proxyImageUrl(place.imageUrl);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showPhoto = img && img !== failedUrl;
  return (
    <div className="relative flex min-w-0 @container">
      <button
        type="button"
        onClick={onSelect}
        aria-haspopup="dialog"
        className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-[10px] p-2.5 text-left transition-colors ${
          isSelected ? 'bg-accent-soft' : 'hover:bg-surface-hover focus-visible:bg-surface-hover'
        }`}
      >
        {showPhoto && (
          <span className="h-11 w-11 shrink-0 overflow-hidden rounded-lg">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img} alt="" className={place.imageLicense === '공공누리 제3유형' ? 'size-full object-contain' : 'size-full object-cover'}
              loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailedUrl(img)} />
          </span>
        )}
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <span className="block text-sm leading-snug font-bold text-foreground">{title}</span>
          {original && <span lang={originalNameLang(place)} className="block truncate text-xs text-muted-2">{original}</span>}
          {place.address && <span className="mt-0.5 block text-xs leading-relaxed text-muted">{place.address}</span>}
          {alternative.notes && <span className="mt-0.5 block text-[13px] text-text-2">{alternative.notes}</span>}
          <span className="mt-0.5 block text-xs font-medium text-muted empty:hidden">
            {place.rating != null && (
              <span className="inline-flex items-center gap-0.5">
                {/* 별점은 상태가 아니라 데이터라 상태색(완료 초록)을 쓰지 않는다 */}
                <Star size={9} className="fill-current text-muted" aria-hidden="true" />
                <span className="tabular-nums">{place.rating}</span>
              </span>
            )}
            {place.rating != null && cost && <span className="@[320px]:hidden"> · </span>}
            {cost && <span className="@[320px]:hidden" title={cost.hint}>{cost.text}</span>}
          </span>
        </span>
        {cost && <span title={cost.hint} className="hidden text-[13px] font-semibold tabular-nums text-text-2 @[320px]:inline">{cost.text}</span>}
        <ChevronRight className="shrink-0 text-accent" size={16} aria-hidden />
      </button>
      {showPhoto && (
        // 출처 링크는 선택 버튼과 겹쳐도 별도 조작할 수 있게 둔다.
        <ImageCredit
          credit={place.imageCredit}
          license={place.imageLicense}
          sourceUrl={place.imageSourceUrl}
          size="sm"
          className="left-[39px] top-1/2 translate-y-[6px]"
        />
      )}
    </div>
  );
}
