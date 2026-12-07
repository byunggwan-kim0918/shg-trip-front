import type {
  CostBasis, CostSummary, DayOfWeek, PlaceFacts, RouteFare, RouteLeg, TransportRoute,
} from '@/lib/types/itinerary';

/**
 * 화면에 쓰는 장소 사실·비용·경로 문구. 확인값·추정값·미확인을 섞지 않는 규칙을 한 곳에 둬서 화면을 다시 그려도 그대로 쓴다.
 * tone: confirmed(확인됨) · estimated(추정) · unknown(미확인, 가기 전에 확인할 것)
 */
export type FactTone = 'confirmed' | 'estimated' | 'unknown';

export interface FactLabel {
  text: string;
  tone: FactTone;
  /** 마우스를 올리면 보이는 설명 */
  hint?: string;
}

const won = (n: number) => `${Math.round(n).toLocaleString()}원`;

const DAY_KO: Record<DayOfWeek, string> = {
  MONDAY: '월', TUESDAY: '화', WEDNESDAY: '수', THURSDAY: '목', FRIDAY: '금', SATURDAY: '토', SUNDAY: '일',
};

/**
 * 스텝·대안의 장소 비용. estimatedCost는 일행 합계라, 확인된 입장료는 1인 금액(facts.admission)으로 적는다.
 * 근거를 기록하기 전 일정은 금액이 있을 때만 추정으로 보인다.
 */
export function placeCostLabel(
  item: { estimatedCost: number | null; costBasis?: CostBasis | null; place?: { facts?: PlaceFacts | null } | null },
): FactLabel | null {
  const basis = item.costBasis;
  const cost = item.estimatedCost;
  const admission = item.place?.facts?.admission ?? null;
  if (basis === 'UNKNOWN') {
    return { text: '입장료 미확인', tone: 'unknown', hint: '공식 입장료를 찾지 못했어요. 합계에 넣지 않았어요.' };
  }
  if (basis === 'CONFIRMED') {
    if (cost === 0 || admission?.free) return { text: '무료 입장', tone: 'confirmed', hint: '공식 출처에서 확인한 값이에요.' };
    if (admission) return { text: `1인 ${won(admission.won)}`, tone: 'confirmed', hint: '공식 출처에서 확인한 금액이에요.' };
  }
  if (cost == null || cost <= 0) return null;
  return { text: `약 ${won(cost)}`, tone: 'estimated', hint: '일행 합계 추정이에요. 메뉴 가격·참고 출처·기본값으로 계산했어요.' };
}

export function lastEntryLabel(facts: PlaceFacts | null | undefined): FactLabel | null {
  if (!facts?.lastEntry) return null;
  const estimated = facts.lastEntryStatus !== 'CONFIRMED';
  return {
    text: `입장 마감 ${facts.lastEntry}${estimated ? ' (참고)' : ''}`,
    tone: estimated ? 'estimated' : 'confirmed',
    hint: estimated ? '출처가 엇갈리거나 오래된 정보예요. 방문 전에 확인해 주세요.' : undefined,
  };
}

export function closedDaysLabel(facts: PlaceFacts | null | undefined): FactLabel | null {
  if (!facts) return null;
  const estimated = facts.closedDaysStatus !== 'CONFIRMED';
  if (facts.closedDays && facts.closedDays.length > 0) {
    return {
      text: `${facts.closedDays.map((d) => DAY_KO[d]).join('·')}요일 휴무${estimated ? ' (참고)' : ''}`,
      tone: estimated ? 'estimated' : 'confirmed',
    };
  }
  if (facts.irregularClosure) return { text: '부정기 휴무', tone: 'unknown', hint: '휴무일이 정해져 있지 않아요. 방문 전에 확인해 주세요.' };
  if (facts.closedDays && facts.closedDays.length === 0 && !estimated) return { text: '정기 휴무 없음', tone: 'confirmed' };
  return null;
}

export function regularMealLabel(facts: PlaceFacts | null | undefined): FactLabel | null {
  if (facts?.regularMeal == null) return null;
  return {
    text: facts.regularMeal ? '식사 메뉴 있음' : '한 끼 식사는 별도 계획',
    tone: 'confirmed',
    hint: '이 장소에서 제공하는 메뉴 기준이에요. 방문일 영업시간은 따로 확인해 주세요.',
  };
}

export function reservationLabel(facts: PlaceFacts | null | undefined): FactLabel | null {
  return facts?.reservationRequired ? { text: '예약 필요', tone: 'unknown', hint: '예약이 필요하다고 안내된 곳이에요.' } : null;
}

const FARE_CONFIRMED = new Set(['CONFIRMED', 'OFFICIAL_TABLE', 'PUBLIC_DATA']);

/** 구간 요금. 일행 전체 원화 금액을 보이고, 근거가 추정이거나 빠진 항목이 있으면 "약"을 붙인다. */
export function fareLabel(fare: RouteFare | null | undefined): FactLabel | null {
  if (!fare || fare.basis === 'FREE') return null;
  if (fare.totalWon == null) return { text: '요금 미확인', tone: 'unknown' };
  const partial = fare.excludes.length > 0;
  const confirmed = FARE_CONFIRMED.has(fare.basis) && !partial;
  return {
    text: `${confirmed ? '' : '약 '}${won(fare.totalWon)}`,
    tone: confirmed ? 'confirmed' : 'estimated',
    hint: partial ? `${fare.excludes.map(excludeLabel).join('·')} 제외` : fare.travellers ? `${fare.travellers}명 기준` : undefined,
  };
}

const EXCLUDES: Record<string, string> = {
  TOLL: '통행료', PARKING: '주차비', NIGHT_SURCHARGE: '심야 할증', TIME_CHARGE: '시간 요금', RENTAL_FEE: '렌터카 대여료',
  UNPRICED_RIDE: '일부 구간 요금',
};

export function excludeLabel(code: string): string {
  return EXCLUDES[code] ?? code;
}

const LEG_MODE: Record<string, string> = {
  WALK: '도보', BUS: '버스', SUBWAY: '지하철', TRAM: '노면전차', RAIL: '열차', TRAIN: '열차', FERRY: '배',
  BICYCLE: '자전거', AIR: '비행기', CABLE: '케이블카', AIRPLANE: '비행기', FLIGHT: '비행기', TAXI: '택시', CAR: '차', CABLE_CAR: '케이블카', GONDOLA: '곤돌라', FUNICULAR: '케이블카',
};

/** "HH:mm" 현지 시각. 시간대가 붙은 ISO 문자열을 그 시간대 그대로 읽는다. */
export function clockOf(iso: string | null | undefined): string | null {
  const m = iso?.match(/T(\d{2}):(\d{2})/);
  return m ? `${m[1]}:${m[2]}` : null;
}

export function accessFareLabel(mode: string, fare: RouteFare): string {
  const ticket = (LEG_MODE[mode] ?? '시설 교통') + ' 왕복';
  if (fare.totalWon == null) return ticket + ' 추가 요금 미확인 · 합계에서 제외';
  const local = fare.total != null && fare.currency && fare.currency !== 'KRW'
    ? ` (${fare.total.toLocaleString('ko-KR')} ${fare.currency})` : '';
  return `${ticket} 성인 ${fare.units}명 기준 약 ${won(fare.totalWon)}${local} 포함 · 이용 여부와 운행 확인 필요`;
}

function transportServiceLabel(leg: RouteLeg): string {
  if (leg.mode === 'RAIL') {
    if (leg.routeType === 101) return leg.routeId?.startsWith('jp-rail:') ? '신칸센' : '고속열차';
    if (leg.line?.includes('特急')) return '특급열차';
  }
  if (leg.mode === 'BUS' && leg.routeType === 200) return '시외·고속버스';
  return LEG_MODE[leg.mode] ?? '이동';
}

/** 탈 것 한 토막 요약: "09:12 버스 102 · 시청 → 해운대 (25분)" */
export function legLabel(leg: RouteLeg, showDeparture = true): string {
  const mode = transportServiceLabel(leg);
  const line = leg.line ? ` ${leg.line}` : '';
  const stops = leg.from && leg.to ? ` · ${leg.from} → ${leg.to}` : '';
  const at = showDeparture ? clockOf(leg.departAt) : null;
  return `${at ? `${at} ` : ''}${mode}${line}${stops} (${leg.minutes}분)`;
}

const SCHEDULE_BASES = new Set(['GTFS_SCHEDULE', 'OFFICIAL_SCHEDULE', 'REALTIME']);

export function confirmedScheduleLabel(route: TransportRoute | null | undefined): FactLabel | null {
  if (route?.status !== 'FOUND' || route.unreachable || !route.legs.some((leg) => leg.mode !== 'WALK')) return null;
  if (route.basis != null && !SCHEDULE_BASES.has(route.basis)) return null;
  if (route.confidence === 'OFFICIAL_SCHEDULE') return { text: '공식 시간표 기준', tone: 'confirmed' };
  if (route.confidence === 'GTFS_SCHEDULE') return { text: '시간표 기준', tone: 'confirmed' };
  return null;
}

export function isEstimatedTravel(route: TransportRoute | null | undefined, travelEstimated = false): boolean {
  return travelEstimated || route?.confidence === 'ESTIMATED' || route?.basis === 'UNVERIFIED_SCHEDULE'
    || route?.status === 'NOT_COVERED' || route?.status === 'UNAVAILABLE';
}

/** 비용 합계 머리말. 추정 금액과 미확인 항목이 있는 부분 합계를 구분한다. */
export function costSummaryLabels(summary: CostSummary) {
  const unknownCount = summary.unknownTransportLegs + (summary.unknownPlaceCosts ?? 0);
  const incomplete = !summary.complete;
  const confirmed = summary.transportConfirmed && summary.placeConfirmed;
  const budget: FactLabel | null = summary.overBudget === true
    ? { text: confirmed ? '예산 초과' : '집계액 기준 예산 초과', tone: 'unknown' }
    : summary.overBudget === false
      ? { text: confirmed ? '예산 안' : '추정액 기준 예산 안', tone: confirmed ? 'confirmed' : 'estimated' }
      : null;
  const missing = [
    summary.unknownPlaceCosts ? `장소 ${summary.unknownPlaceCosts}곳` : null,
    summary.unknownTransportLegs ? `이동 ${summary.unknownTransportLegs}구간` : null,
  ].filter(Boolean).join(', ');
  return {
    total: `${incomplete ? '부분 합계 ' : confirmed ? '' : '약 '}${won(summary.total)}`,
    perPerson: summary.perPerson != null ? `1인 ${incomplete ? '부분 합계 ' : confirmed ? '' : '약 '}${won(summary.perPerson)}` : null,
    note: unknownCount > 0
      ? `금액을 모르는 ${missing}은 합계에 넣지 않았어요`
      : summary.excludes.length > 0
        ? `${summary.excludes.map(excludeLabel).join('·')}는 합계에 없어요`
        : summary.transportConfirmed && summary.placeConfirmed
          ? '모든 금액을 공식 출처로 확인했어요'
          : '일부 금액은 추정이에요',
    budget,
  };
}
