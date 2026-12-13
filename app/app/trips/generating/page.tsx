import { REGIONS } from '@/lib/trips/regions';
import LoadingScreen from '@/components/itinerary/LoadingScreen';

const countries = Object.fromEntries(REGIONS.map(({ name, country }) => [name, country]));

export default function ItineraryLoadingPage() {
  return <LoadingScreen countries={countries} />;
}
