import ItineraryListLoader from '@/components/dashboard/ItineraryListLoader';
import TripChat from '@/components/trip-chat/TripChat';
import { getPlanPlaces } from '@/lib/trips/planPlaces';

export default function TripsPage() {
  return <ItineraryListLoader empty={<TripChat places={getPlanPlaces()} />} />;
}
