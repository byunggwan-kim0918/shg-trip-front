import { resolvePlaceArt } from '@/lib/constants/placeIcons';
import PlaceIllustration from './PlaceIllustration';

interface Props {
  category?: string | null;
  className?: string;
}

export default function PlaceFallbackArt({ category, className = '' }: Props) {
  const art = resolvePlaceArt(category);
  return <PlaceIllustration art={art} className={className} />;
}
