'use client';

import { useState } from 'react';
import Image from 'next/image';
import type { ItinerarySummary } from '@/lib/types/itinerary';
import { proxyImageUrl } from '@/lib/utils/imageUrl';
import { thumbnail } from '@/components/trip-chat/chatPhotos.mjs';
import { destinationPhoto } from '@/components/trip-chat/travelIdeas';
import ImageCredit from './ImageCredit';
import DestinationLandscape from './DestinationLandscape';

type Cover = Pick<ItinerarySummary, 'id' | 'coverImage' | 'coverImageLicense' | 'coverImageCredit' | 'coverImageSourceUrl'>;

interface Props {
  city: string;
  trip?: Cover;
  regionalCovers?: Cover[];
  variant?: number;
}

export default function DestinationThumbnail({ city, trip, regionalCovers = [], variant }: Props) {
  const [failed, setFailed] = useState<string[]>([]);
  const original = destinationPhoto(city);
  const candidates = [
    { src: proxyImageUrl(trip?.coverImage), owner: trip },
    { src: original && thumbnail(original), owner: undefined },
    { src: original, owner: undefined },
    ...regionalCovers.map(owner => ({ src: proxyImageUrl(owner.coverImage), owner })),
  ];
  const chosen = candidates.find(({ src }) => src && !failed.includes(src));
  if (!chosen?.src) return <DestinationLandscape city={city} variant={variant ?? trip?.id} />;
  const { src, owner } = chosen;

  return <>
    <Image width={320} height={200} unoptimized src={src} alt="" referrerPolicy="no-referrer" onError={() => setFailed(prev => [...prev, src])}
      className={owner?.coverImageLicense === '공공누리 제3유형' ? 'size-full object-contain' : 'size-full object-cover'} />
    {owner && <ImageCredit credit={owner.coverImageCredit} license={owner.coverImageLicense}
      sourceUrl={owner.coverImageSourceUrl} className="bottom-1.5 right-1.5" />}
  </>;
}
