'use client';

import { useState } from 'react';
import Image from 'next/image';
import type { ItinerarySummary } from '@/lib/types/itinerary';
import { proxyImageUrl } from '@/lib/utils/imageUrl';
import { destinationPhoto } from '@/components/trip-chat/travelIdeas';
import ImageCredit from './ImageCredit';
import PlaceFallbackArt from './PlaceFallbackArt';

interface Props {
  city: string;
  trip?: Pick<ItinerarySummary, 'coverImage' | 'coverImageLicense' | 'coverImageCredit' | 'coverImageSourceUrl'>;
  fallback?: React.ReactNode;
}

export default function DestinationThumbnail({ city, trip, fallback }: Props) {
  const [failed, setFailed] = useState<string[]>([]);
  const url = proxyImageUrl(trip?.coverImage);
  const src = [url, destinationPhoto(city)].find(s => s && !failed.includes(s));
  if (!src) return fallback ?? <PlaceFallbackArt className="size-full" />;

  return <>
    <Image width={320} height={200} unoptimized src={src} alt="" referrerPolicy="no-referrer" onError={() => setFailed(prev => [...prev, src])}
      className={src === url && trip?.coverImageLicense === '공공누리 제3유형' ? 'size-full object-contain' : 'size-full object-cover'} />
    {trip && src === url && <ImageCredit credit={trip.coverImageCredit} license={trip.coverImageLicense}
      sourceUrl={trip.coverImageSourceUrl} className="bottom-1.5 right-1.5" />}
  </>;
}
