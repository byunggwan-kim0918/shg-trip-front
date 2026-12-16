import {
  Landmark,
  Utensils,
  Coffee,
  BedDouble,
  Compass,
  ShoppingBag,
  MapPin,
  Footprints,
  Bus,
  Train,
  Car,
  Bike,
  Plane,
  Train as SubwayTrain,
  Car as TaxiCar,
  TreePine,
  Waves,
  Mountain,
  Palette,
  Ship,
  Binoculars,
  Castle,
  University,
  Church,
  Croissant,
  FerrisWheel,
  IceCreamCone,
  Martini,
  MoonStar,
  MountainSnow,
  Store,
  Ticket,
  TrainFront,
} from 'lucide-react';
import { LucideIcon } from 'lucide-react';

const CATEGORY_ICON_MAP: Record<string, LucideIcon> = {
  attraction: Landmark,
  관광: Landmark,
  restaurant: Utensils,
  맛집: Utensils,
  cafe: Coffee,
  카페: Coffee,
  accommodation: BedDouble,
  숙소: BedDouble,
  experience: Compass,
  액티비티: Compass,
  shopping: ShoppingBag,
  쇼핑: ShoppingBag,
};

const TRANSPORT_ICON_MAP: Record<string, LucideIcon> = {
  WALK: Footprints,
  BUS: Bus,
  TRAIN: Train,
  SUBWAY: SubwayTrain,
  TAXI: TaxiCar,
  CAR: Car,
  BIKE: Bike,
  FLIGHT: Plane,
  DRIVE: Car,
  FERRY: Ship,
};

export function getCategoryIcon(category: string): LucideIcon {
  return CATEGORY_ICON_MAP[category] || MapPin;
}

export function getTransportIcon(transport: string): LucideIcon {
  return TRANSPORT_ICON_MAP[transport] || Footprints;
}

export type PlaceArtGroup = 'food' | 'culture' | 'nature' | 'leisure' | 'shopping' | 'stay' | 'transport' | 'default';

export interface PlaceArt {
  icon: LucideIcon;
  group: PlaceArtGroup;
}

/**
 * Foursquare 경로("Dining and Drinking > Bar > Sake Bar")를 위에서부터 읽어 처음 맞는 규칙을 쓴다.
 * "Landmarks and Outdoors" 같은 넓은 경로가 세부 분류를 가리지 않게 세부 규칙을 앞에 둔다.
 */
const PLACE_ART_RULES: Array<[RegExp, LucideIcon, PlaceArtGroup]> = [
  [/night market|야시장/, MoonStar, 'shopping'],
  [/lodging|accommodation|hotel|hostel|resort|\binn\b|숙소|호텔|펜션|리조트|게스트하우스/, CATEGORY_ICON_MAP.accommodation, 'stay'],
  [/airport|공항/, TRANSPORT_ICON_MAP.FLIGHT, 'transport'],
  [/\btrain\b|rail station|metro station|tram station|subway|기차역|지하철역|철도역/, TrainFront, 'transport'],
  [/ferry|pier|여객선/, Ship, 'transport'],
  [/travel and transportation|transport hub|bus station|터미널|버스/, TRANSPORT_ICON_MAP.BUS, 'transport'],
  [/bakery|donut|bagel|pastry|베이커리|빵집|제과점/, Croissant, 'food'],
  [/dessert|ice cream|디저트/, IceCreamCone, 'food'],
  [/caf[eé](?!teria)|coffee|tea room|tea house|juice bar|bubble tea|카페/, CATEGORY_ICON_MAP.cafe, 'food'],
  [/\bbar\b|\bpub\b|night ?club|lounge|izakaya|brewery/, Martini, 'food'],
  [/dining and drinking|restaurant|food court|food truck|맛집|식당|음식점|한식|일식|양식|중식|국밥|분식|스시|면\s?요리|두부\s?요리/, CATEGORY_ICON_MAP.restaurant, 'food'],
  [/amusement park|theme park|water park|\bzoo\b|aquarium|arcade|놀이공원|테마파크/, FerrisWheel, 'leisure'],
  [/church|cathedral|chapel/, Church, 'culture'],
  [/castle|palace|궁궐|고궁/, Castle, 'culture'],
  [/museum|art gallery|exhibit|cultural center|박물관|미술관|전시관/, Palette, 'culture'],
  [/temple|shrine|spiritual center|사찰|신사|절터/, University, 'culture'],
  [/performing arts|theater|theatre|concert|music venue|movie|arts and entertainment/, Ticket, 'leisure'],
  [/bridge|교량|대교|다리$/, Waves, 'culture'],
  [/scenic lookout|observation|tower|viewpoint/, Binoculars, 'nature'],
  [/beach|lake|river|waterfall|\bbay\b|harbor|marina|island|hot spring|coast|해변|해수욕장|해안|호수|바다/, Waves, 'nature'],
  [/\bski\b/, MountainSnow, 'nature'],
  [/mountain|volcano|hiking|trail/, Mountain, 'nature'],
  [/park|garden|forest|great outdoors|campground|\bfarm\b|공원|정원|자연|산책/, TreePine, 'nature'],
  [/market|시장/, Store, 'shopping'],
  [/retail|shopping|mall|department store|store|boutique|쇼핑/, CATEGORY_ICON_MAP.shopping, 'shopping'],
  [/historic|monument|memorial|structure|attraction|landmark|plaza|관광|문화|유적|명소/, CATEGORY_ICON_MAP.attraction, 'culture'],
  [/sports and recreation|outdoor activity|golf|indoor play|experience|액티비티/, CATEGORY_ICON_MAP.experience, 'leisure'],
];

/** 사진이 없는 자리에 그릴 분류 그림. 모르는 분류는 중립적인 풍경으로 그린다. */
export function resolvePlaceArt(category: string | null | undefined): PlaceArt {
  const lower = category?.toLowerCase() ?? '';
  for (const [pattern, icon, group] of PLACE_ART_RULES) {
    if (pattern.test(lower)) return { icon, group };
  }
  return { icon: MapPin, group: 'default' };
}
