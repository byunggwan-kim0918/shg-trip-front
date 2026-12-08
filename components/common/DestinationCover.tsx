'use client';

import { useEffect, useState } from 'react';
import { proxyImageUrl } from '@/lib/utils/imageUrl';
import ImageCredit from './ImageCredit';
import PlaceFallbackArt from './PlaceFallbackArt';

interface Props {
  destination: string;
  /** 없으면 분류 그림으로 그린다. */
  imageUrl?: string | null;
  /** 사진이 보일 때 왼쪽 아래 ⓘ로 보인다. 카드 전체가 버튼이면 넘기지 말고 버튼 밖에 따로 둔다. */
  imageCredit?: string | null;
  imageLicense?: string | null;
  imageSourceUrl?: string | null;
  scrim?: boolean;
  className?: string;
  /** 사진을 불러오지 못하면 한 번 부른다. */
  onImageError?: () => void;
}

export default function DestinationCover({
  destination,
  imageUrl,
  imageCredit,
  imageLicense,
  imageSourceUrl,
  scrim = false,
  className = '',
  onImageError,
}: Props) {
  const img = proxyImageUrl(imageUrl);
  const [imgError, setImgError] = useState(false);
  const onPhoto = Boolean(img) && !imgError;
  // imageUrl이 비동기로 채워지면 이전 에러 상태 때문에 새 URL을 건너뛰지 않게 한다.
  useEffect(() => { setImgError(false); }, [img]);
  return (
    <div className={`relative overflow-hidden ${className}`}>
      {img && !imgError ? (
        <img
          src={img} decoding="async" referrerPolicy="no-referrer"
          alt={destination}
          className="absolute inset-0 h-full w-full object-cover"
          loading="lazy"
          onError={() => {
            setImgError(true);
            onImageError?.();
          }}
        />
      ) : (
        <PlaceFallbackArt size="banner" className="absolute inset-0" />
      )}

      {scrim && (
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(6,8,12,0.6) 0%, rgba(6,8,12,0.2) 55%, rgba(6,8,12,0) 100%)',
          }}
        />
      )}

      {onPhoto && (
        <ImageCredit credit={imageCredit} license={imageLicense} sourceUrl={imageSourceUrl} className="bottom-2 left-2" />
      )}
    </div>
  );
}
