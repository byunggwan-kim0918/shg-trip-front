import { preload } from 'react-dom';
import { photoFiles, thumbnail } from '@/components/trip-chat/chatPhotos.mjs';
import { destinationIdeas } from '@/components/trip-chat/travelIdeas';
import TripChat from '@/components/trip-chat/TripChat';
import { getPlanPlaces } from '@/lib/trips/planPlaces';

export default function PlanNewPage() {
  // 세션과 상담 상태를 확인하는 동안 공개 예시 사진만 준비한다.
  preload(thumbnail(photoFiles.keepsake), { as: 'image' });
  for (const { photo } of destinationIdeas) preload(thumbnail(photo), { as: 'image' });
  return <TripChat places={getPlanPlaces()} />;
}
