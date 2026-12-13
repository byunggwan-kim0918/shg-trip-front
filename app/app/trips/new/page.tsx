import TripChat from '@/components/trip-chat/TripChat';
import { getPlanPlaces } from '@/lib/trips/planPlaces';

export default function PlanNewPage() {
  return <TripChat places={getPlanPlaces()} />;
}
