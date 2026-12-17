/** 백엔드 TransportationMode 값. DRIVE는 차로 국내 도시를 옮기는 구간이다. */
export type TransportType = 'WALK' | 'CAR' | 'BUS' | 'TRAIN' | 'SUBWAY' | 'TAXI' | 'BIKE' | 'FLIGHT' | 'DRIVE' | 'FERRY';

/** 장소 사실의 확인 수준. CONFIRMED는 공식·관광기관·공개 데이터, ESTIMATED는 참고 출처·낡은 값이다. */
export type FactStatus = 'CONFIRMED' | 'ESTIMATED';

/** 장소 비용(입장료·식사·숙박) 근거. UNKNOWN이면 금액을 모르는 것이고 0원이 아니다. */
export type CostBasis = 'CONFIRMED' | 'ESTIMATED' | 'UNKNOWN';

export type DayOfWeek = 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY';

/** 백엔드 PlaceFactsResponse. 값이 없는 필드는 null이고 화면은 그 항목을 그리지 않는다. */
export interface PlaceFacts {
  admission: { won: number; free: boolean; status: FactStatus } | null;
  /** 마지막 입장 "HH:mm" */
  lastEntry: string | null;
  lastEntryStatus: FactStatus | null;
  /** 정기 휴무 요일. 빈 배열은 "정기 휴무 없음"이 적힌 것이다. */
  closedDays: DayOfWeek[] | null;
  closedDaysStatus: FactStatus | null;
  irregularClosure: boolean;
  /** 한 사람 한 끼 추정(원) */
  mealWon: number | null;
  reservationRequired: boolean | null;
  regularMeal?: boolean | null;
  sources: Array<{ field: string; kind: string; url: string | null; observedAt: string | null; status: FactStatus }>;
}

/** 백엔드 TransportRoute.Fare. 금액은 현지 통화(total)와 원화(totalWon)를 따로 둔다. */
export interface RouteFare {
  amount: number | null;
  currency: string | null;
  per: 'PERSON' | 'VEHICLE';
  units: number;
  travellers: number | null;
  total: number | null;
  totalWon: number | null;
  /** FREE·CONFIRMED·OFFICIAL_TABLE·PUBLIC_DATA·ESTIMATED·UNKNOWN */
  basis: string;
  /** 금액에 넣지 못한 항목(TOLL·PARKING·NIGHT_SURCHARGE·TIME_CHARGE·RENTAL_FEE) */
  excludes: string[];
}

/** 백엔드 TransportRoute.Leg. 시각은 현지 시간대가 붙은 ISO-8601이다. */
export interface RouteLeg {
  polyline6?: string | null;
  distanceMeters?: number | null;
  durationSeconds?: number | null;
  routeType?: number | null;
  routeId?: string | null;
  mode: string;
  line: string | null;
  operator: string | null;
  from: string | null;
  to: string | null;
  departAt: string | null;
  arriveAt: string | null;
  minutes: number;
  headsign: string | null;
  fromPlatform: string | null;
  trainNumber: string | null;
  fare: number | null;
  fareCurrency: string | null;
}

/** 백엔드 TransportRoute. 경로 엔진이 확인한 구간 근거다. */
export interface TransportRoute {
  fromPlaceId?: number | null;
  toPlaceId?: number | null;
  /** OFFICIAL_SCHEDULE·GTFS_SCHEDULE·ESTIMATED·UNAVAILABLE */
  confidence: string;
  basis?: string | null;
  status: string;
  provider: string | null;
  note?: string | null;
  departAt: string | null;
  arriveAt: string | null;
  waitMinutes: number | null;
  transfers: number | null;
  legs: RouteLeg[];
  fare: RouteFare | null;
  /** 고른 수단으로는 그 시각에 갈 수 없음 */
  unreachable: boolean;
}

/** 백엔드 ItineraryResponse.CostSummary. 모르는 금액은 0원으로 더하지 않고 따로 센다. */
export interface CostSummary {
  accessFares?: Array<{ dayNumber: number; placeId: number; mode: string; fare: RouteFare }>;
  placeCost: number;
  transportCost: number;
  unknownTransportLegs: number;
  unknownPlaceCosts?: number;
  total: number;
  /** 모든 금액을 알고 빠진 항목이 없다 */
  complete: boolean;
  travellers: number | null;
  perPerson: number | null;
  days: Array<{ dayNumber: number; placeCost: number; transportCost: number; unknownTransportLegs: number;
    unknownPlaceCosts?: number }>;
  /** 아는 금액만으로 넘으면 true, 모두 알고 안 넘으면 false, 판단할 수 없으면 null */
  overBudget: boolean | null;
  excludes: string[];
  transportConfirmed: boolean;
  placeConfirmed?: boolean;
}

export interface BudgetCosts {
  lodging: number;
  meals: number;
  visits: number;
  transport: number;
  confirmed: number;
  estimated: number;
  unknown: number;
}

export type BudgetAssessment =
  | 'CONFIRMED_OVER'
  | 'ESTIMATED_OVER'
  | 'UNKNOWN_REMAINS'
  | 'ESTIMATED_WITHIN'
  | 'CONFIRMED_WITHIN';

export interface BudgetComparison {
  policy: 'CAP' | 'TARGET' | null;
  current: BudgetCosts;
  option: {
    removed: Array<{ placeId: number; day: number; name: string }>;
    projected: BudgetCosts;
  } | null;
  assessment?: BudgetAssessment;
  optionAssessment?: BudgetAssessment | null;
}

/** 백엔드 Itinerary status enum 값 */
export type ItineraryStatus = 'DRAFT' | 'FINALIZED' | 'ARCHIVED';

/** 백엔드 Itinerary.StoryStatus 값. 판별하지 못한 옛 일정은 null이다. */
export type StoryStatus = 'PENDING' | 'DONE' | 'FAILED';

/** 백엔드 PlaceResponse */
export interface Place {
  id: number;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  category: string;
  region: string | null;
  country: string | null;
  rating: number | null;
  priceLevel: number | null;
  openingHours: string | null;
  imageUrl: string | null;
  /** 보강 배치가 만든 짧은 소개. 화면 표시는 lib/utils/placeDescription을 거친다. */
  description?: string | null;
  /** 위키미디어 공용 사진의 저작자·라이선스·원본 파일 페이지. TourAPI 사진과 과거 응답엔 없다. */
  imageCredit?: string | null;
  imageLicense?: string | null;
  imageSourceUrl?: string | null;
  /** 해외 장소의 한국어 이름. 국내 장소와 과거 응답엔 없다. 화면 표시는 lib/utils/placeName을 거친다. */
  nameKo?: string | null;
  /** 영업시간이 공식 출처에서 왔는지. 아니면 화면에 "(참고)"를 붙인다. */
  hoursConfirmed?: boolean;
  websiteUrl?: string | null;
  phone?: string | null;
  /** 입장료·마지막 입장·휴무·예약·식사 가격. 사실이 없거나 과거 응답이면 없다. */
  facts?: PlaceFacts | null;
}

/** 백엔드 AlternativeOptionResponse */
export interface AlternativeOption {
  id: number;
  optionOrder: number;
  place: Place;
  /** 지금 스텝 장소와 견준 한 줄 설명("해산물 · 지금 장소에서 600m"). 서버가 응답할 때 만들고, 설명할 것이 없으면 null이다. */
  notes: string | null;
  estimatedCost: number | null;
  costBasis?: CostBasis | null;
}

/** 백엔드 ItineraryStepResponse */
export interface ItineraryStep {
  id: number;
  stepOrder: number;
  dayNumber: number;
  startTime: string | null;   // "09:00"
  endTime: string | null;     // "11:00"
  place: Place | null;
  transportationMode: TransportType | null;
  transportationDuration: number | null;  // 분
  transportationDistance: number | null;  // km
  transportationCost: number | null;
  notes: string | null;
  /** 장소의 한 줄 설명(종류·알려진 정도). 숙소·교통 거점은 null이다. */
  placeNote?: string | null;
  userNotes: string | null;
  estimatedCost: number | null;
  alternatives: AlternativeOption[];
  /** 이동 시간이 노선·시간표가 아닌 거리로 추정한 값인지. */
  travelEstimated?: boolean;
  /** 이동 구간 근거(탈 것·정류장·시각·요금). 거리 추정만 했으면 없다. */
  transportationRoute?: TransportRoute | null;
  /** 장소 비용 근거. UNKNOWN이면 estimatedCost가 비어 있다. 과거 일정은 없다. */
  costBasis?: CostBasis | null;
  /** 숙소·공항·역. 순서를 바꾸거나 다른 날로 옮길 수 없다. */
  fixed?: boolean;
  reservation?: {
    date: string;
    earliestStart: string;
    latestStart: string | null;
    durationMinutes: number | null;
  } | null;
  mealBreaks?: {
    meal: 'LUNCH' | 'DINNER';
    setting: 'INSIDE_FACILITY' | 'STATION_TRANSFER';
    startTime: string;
    endTime: string;
    location: string;
    costBasis: 'UNKNOWN';
  }[];
}

/** 백엔드 AlternativePreviewResponse.Leg. 다시 잰 구간은 직선거리 기준 추정이다. */
export interface PreviewLeg {
  mode: TransportType | null;
  durationMin: number | null;
  distanceKm: number | null;
  cost: number | null;
}

/** 백엔드 AlternativePreviewResponse. 대안으로 바꾸기 전에 보여 줄 변화이고 일정은 바뀌지 않는다. */
export interface AlternativePreview {
  /** 같은 날 앞 스텝에서 오는 구간. 앞 스텝이 없으면 null. */
  incoming: { before: PreviewLeg; after: PreviewLeg } | null;
  /** 같은 날 다음 스텝으로 가는 구간. 다음 스텝이 없으면 null. */
  outgoing: { before: PreviewLeg; after: PreviewLeg } | null;
  costBefore: number | null;
  costAfter: number | null;
  /** 이 스텝 시각에 영업하는지. 영업시간이나 날짜를 모르면 null. */
  openAtTime: boolean | null;
  closedThatDay: boolean;
  /** 대안 장소가 이미 다른 스텝으로 들어 있는 날. 없으면 null. */
  alreadyOnDay: number | null;
  resolvedNotices: string[];
  newNotices: string[];
  /** 바꾸면 그날 들어갈 수 없는 곳이 생겨 적용되지 않는 이유. 바꿀 수 있으면 null. */
  blockedReason: string | null;
  /** 숙소면 함께 바뀌는 연박 밤 수. 숙소가 아니면 1. */
  nights: number;
}

/** 백엔드 ItineraryResponse */
export interface Itinerary {
  id: number;
  /** 소유자 응답의 편집 버전. 0도 유효하다. 공유는 null, 버전 도입 전 응답은 필드가 없다. */
  revision?: number | null;
  title: string | null;
  destination: string;
  startDate: string;   // "2026-05-01"
  endDate: string;     // "2026-05-03"
  totalBudget: number | null;
  estimatedCost: number | null;
  coverImage: string | null;
  /** coverImage의 출처. 의미는 Place.imageCredit 등과 같다. */
  coverImageCredit?: string | null;
  coverImageLicense?: string | null;
  coverImageSourceUrl?: string | null;
  tags: string[];
  status: ItineraryStatus;
  /** 해소하지 못한 품질 문제 안내("N일차 본문. 할 일."). 편집하면 서버가 지금 일정 기준으로 다시 만든다. */
  qualityNotices?: string[];
  steps: ItineraryStep[];
  /** 곧 한국어 이름·소개가 채워질 스텝 장소 id. 공유 응답과 과거 응답엔 없다. */
  enrichingPlaceIds?: number[];
  storyStatus?: StoryStatus | null;
  /** 서버가 근거별로 나눠 센 비용 합계. 공유 응답·과거 응답에도 있다. */
  costSummary?: CostSummary | null;
  budgetComparison?: BudgetComparison | null;
}

/** 백엔드 ItinerarySummaryResponse (목록용) */
export interface ItinerarySummary {
  id: number;
  title: string | null;
  destination: string;
  startDate: string;
  endDate: string;
  status: ItineraryStatus;
  createdAt: string;
  coverImage: string | null;
  coverImageCredit?: string | null;
  coverImageLicense?: string | null;
  coverImageSourceUrl?: string | null;
  tags: string[];
}

export interface DayGroup {
  dayNumber: number;
  steps: ItineraryStep[];
}

/** 스텝 메모에는 이야기 전에 넣은 이유가 먼저 들어가므로, 메모가 아니라 서버의 이야기 상태로 판단한다. */
export function hasPendingStory(itin: Itinerary): boolean {
  return itin.storyStatus === 'PENDING';
}

/** 보강을 기다리는 장소가 있으면 결과 화면이 다시 조회해 그 장소의 이름·소개를 채운다. */
export function hasEnrichingPlaces(itin: Itinerary): boolean {
  return (itin.enrichingPlaceIds?.length ?? 0) > 0;
}

export function groupStepsByDay(steps: ItineraryStep[]): DayGroup[] {
  const map = new Map<number, ItineraryStep[]>();
  for (const step of steps) {
    const list = map.get(step.dayNumber) ?? [];
    list.push(step);
    map.set(step.dayNumber, list);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a - b)
    .map(([dayNumber, daySteps]) => ({
      dayNumber,
      steps: daySteps.sort((a, b) => a.stepOrder - b.stepOrder),
    }));
}
