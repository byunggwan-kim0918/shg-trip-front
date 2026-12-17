import { addStep, deleteStep, moveStep, reorderSteps, restoreLastEdit, StepEditError } from '@/lib/data/itineraryService';
import type { CostBasis, Itinerary, ItineraryStep } from '@/lib/types/itinerary';
import { displayName } from '@/lib/utils/placeName';

export type StepEdit =
  | { kind: 'reorder'; day: number; ids: number[] }
  | { kind: 'move'; id: number; day: number }
  | { kind: 'add'; placeId: number; day: number }
  | { kind: 'delete'; id: number };

type Restore = { kind: 'restore'; revision: number; day: number; target: ReturnType<typeof undoSnapshot> };
export type SavedEdit = { changes?: string[]; undo: Restore | null; message: string; focusId?: number };

export function restorePoint(before: Itinerary, after: Itinerary, day: number): Restore | null {
  if (before.id !== after.id || before.revision == null || after.revision == null || after.revision <= before.revision) return null;
  return { kind: 'restore', revision: after.revision, target: undoSnapshot(before), day };
}

const basisLabel: Record<CostBasis, string> = {
  ESTIMATED: '추정', CONFIRMED: '확인됨', UNKNOWN: '미확인',
};

function options(step: ItineraryStep) {
  return step.alternatives?.slice().sort((a, b) => a.optionOrder - b.optionOrder || a.place.id - b.place.id)
    .map(a => [a.optionOrder, a.place.id, a.estimatedCost, a.costBasis]);
}

function placeChanges(before: ItineraryStep, after: ItineraryStep) {
  const fields: string[] = [];
  const amount = (s: ItineraryStep) => s.estimatedCost == null || s.costBasis === 'UNKNOWN'
    ? '미확인' : s.estimatedCost.toLocaleString('ko-KR') + '원';
  const basis = (s: ItineraryStep) => s.costBasis ? basisLabel[s.costBasis] : '정보 없음';
  if (amount(before) !== amount(after)) fields.push('장소 비용 ' + amount(before) + ' → ' + amount(after));
  if (basis(before) !== basis(after)) fields.push('비용 근거 ' + basis(before) + ' → ' + basis(after));
  if (stableKey(options(before)) !== stableKey(options(after))) {
    const from = before.alternatives?.length;
    const to = after.alternatives?.length;
    fields.push(from == null || to == null || from === to ? '대안 정보 변경' : '대안 ' + from + '곳 → ' + to + '곳');
  }
  if (stableKey(before.reservation ?? null) !== stableKey(after.reservation ?? null)) fields.push('예약 조건 변경');
  if (!!before.fixed !== !!after.fixed) fields.push(after.fixed ? '방문 고정' : '방문 고정 해제');
  if (before.userNotes !== after.userNotes) fields.push('메모 변경');
  return fields;
}

// 스텝 ID가 재발급된 경우에만 적용한다. 삭제가 끼면 뒤 방문의 절대 순번도 바뀐다.
// 확실히 삭제한 방문을 제외하고 같은 날 같은 장소의 방문 수가 일치할 때만 방문 순서로 연결한다.
function reissuedSteps(before: Itinerary, after: Itinerary, deletedId?: number) {
  const unmatched = (steps: ItineraryStep[], other: ItineraryStep[], removed?: number) => {
    const retained = new Set(other.map(s => s.id));
    const groups = new Map<string, ItineraryStep[]>();
    for (const step of steps) {
      if (step.id === removed || retained.has(step.id) || !step.place) continue;
      const key = step.dayNumber + '/' + step.place.id;
      const group = groups.get(key) ?? [];
      group.push(step);
      groups.set(key, group);
    }
    return groups;
  };
  const from = unmatched(before.steps, after.steps, deletedId);
  const to = unmatched(after.steps, before.steps);
  const matches = new Map<number, ItineraryStep>();
  const byOrder = (a: ItineraryStep, b: ItineraryStep) => a.stepOrder - b.stepOrder;
  for (const [key, next] of to) {
    const previous = from.get(key);
    if (!previous || previous.length !== next.length) continue;
    previous.sort(byOrder);
    next.sort(byOrder).forEach((step, i) => matches.set(step.id, previous[i]));
  }
  return matches;
}

/** 저장 전후 서버가 반환한 값만 비교한다. 빠진 비용이나 이동 구간을 0으로 간주하지 않는다. */
export function editChanges(before: Itinerary, after: Itinerary, deletedId?: number): string[] {
  const changes: string[] = [];
  const old = new Map(before.steps.map(step => [step.id, step]));
  const replaced = reissuedSteps(before, after, deletedId);
  const amount = (n: number) => n.toLocaleString('ko-KR') + '원';
  const a = before.costSummary;
  const b = after.costSummary;
  if (a?.complete && b?.complete && a.total !== b.total) {
    changes.push(`여행 예상 비용 ${amount(a.total)} → ${amount(b.total)}`);
  } else if (a && b && a.complete !== b.complete) {
    changes.push(b.complete ? `여행 예상 비용 ${amount(b.total)}` : '비용을 알 수 없는 항목이 있어요.');
  }
  for (const step of after.steps) {
    const prev = old.get(step.id) ?? replaced.get(step.id);
    if (prev) old.delete(prev.id);
    if (!step.place) continue;
    if (!prev) {
      changes.push(`${step.dayNumber}일차 ${displayName(step.place)} 추가${step.startTime ? ' · ' + step.startTime : ''}`);
      continue;
    }
    const fields = prev.place?.id === step.place.id ? placeChanges(prev, step) : [];
    if (prev.dayNumber !== step.dayNumber) fields.push(`${prev.dayNumber}일차에서 이동`);
    if (prev.place && prev.place.id !== step.place.id) fields.push(`${displayName(prev.place)}에서 변경`);
    if (prev.startTime && step.startTime && prev.startTime !== step.startTime) {
      fields.push(`${prev.startTime} → ${step.startTime}`);
    }
    const from = prev.transportationDuration;
    const to = step.transportationDuration;
    if (from != null && to != null && from !== to) fields.push(`이동 ${from}분 → ${to}분`);
    const km = prev.transportationDistance;
    const nextKm = step.transportationDistance;
    if (typeof km === 'number' && typeof nextKm === 'number' && km.toFixed(1) !== nextKm.toFixed(1)) {
      fields.push(`${km.toFixed(1)} → ${nextKm.toFixed(1)}km`);
    }
    if (fields.length) changes.push(`${step.dayNumber}일차 ${displayName(step.place)} · ${fields.join(' · ')}`);
  }
  for (const step of old.values()) {
    if (step.place) changes.push(`${step.dayNumber}일차 ${displayName(step.place)} 삭제`);
  }
  return changes;
}

function idsFor(trip: Itinerary, day: number) {
  return trip.steps.filter(s => s.dayNumber === day).sort((a, b) => a.stepOrder - b.stepOrder).map(s => s.id);
}

// JSON 객체의 키 순서에는 의미가 없다. 방문과 노선 구간의 순서는 유지한다.
function stableKey(value: unknown) {
  return JSON.stringify(value, (_, item: unknown) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    return Object.fromEntries(Object.entries(item).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
  });
}

// 쓰기 직전에는 삭제·이동 대상의 ID도 대조한다. 재삽입은 같은 방문에 새 ID를 부여할 수 있다.
function visitState(trip: Itinerary, includeIds: boolean) {
  return {
    '여행 정보': stableKey([trip.id, trip.status, trip.startDate, trip.endDate, trip.totalBudget]),
    '방문 순서와 장소': stableKey(trip.steps.map(s => [includeIds ? s.id : null, s.dayNumber, s.stepOrder, s.place?.id])),
    '방문 시간': stableKey(trip.steps.map(s => [s.startTime, s.endTime, s.mealBreaks])),
    '고정 여부': stableKey(trip.steps.map(s => s.fixed)),
    '예약': stableKey(trip.steps.map(s => s.reservation)),
    '메모': stableKey(trip.steps.map(s => s.userNotes)),
    '이동': stableKey(trip.steps.map(s => {
      const route = s.transportationRoute;
      return [s.transportationMode, s.transportationDuration, s.transportationDistance, s.travelEstimated,
        route && { ...route, fare: undefined, legs: route.legs?.map(leg => ({
          ...leg, fare: undefined, fareCurrency: undefined,
        })) },
      ];
    })),
  };
}

// 비용 및 대안은 같은 방문에도 갱신될 수 있다. 변경은 알리되 다른 사용자의 편집으로 단정하지 않는다.
export function undoSnapshot(trip: Itinerary) {
  const summary = trip.costSummary;
  return {
    visits: visitState(trip, false),
    prices: stableKey([
      trip.estimatedCost, summary?.total, summary?.placeCost, summary?.transportCost,
      summary?.perPerson, summary?.travellers, summary?.days, summary?.accessFares,
      trip.steps.map(s => [s.estimatedCost, s.transportationCost, s.transportationRoute?.fare,
        s.transportationRoute?.legs?.map(leg => [leg.fare, leg.fareCurrency])]),
    ]),
    evidence: stableKey([
      summary?.complete, summary?.unknownPlaceCosts, summary?.unknownTransportLegs,
      summary?.placeConfirmed, summary?.transportConfirmed, summary?.overBudget,
      summary?.excludes?.slice().sort(), trip.steps.map(s => s.costBasis),
    ]),
    alternatives: stableKey(trip.steps.map(options)),
    notices: stableKey(trip.qualityNotices ?? []),
  };
}

export function scheduleKey(trip: Itinerary, scope: 'full' | 'write' | 'read' = 'full') {
  return JSON.stringify(scope === 'full' ? undoSnapshot(trip) : visitState(trip, scope === 'write'));
}

export function sameVisits(a: Itinerary, b: Itinerary, scope: 'write' | 'read' = 'write') {
  return scheduleKey(a, scope) === scheduleKey(b, scope);
}

export function undoMessage(target: Restore['target'], actual: Itinerary) {
  if (!target) return '이전 일정과 비교할 수 없어요. 저장된 내용을 확인해 주세요.';
  const now = undoSnapshot(actual);
  const fields: string[] = [];
  if (target.prices !== now.prices) fields.push('비용');
  if (target.evidence !== now.evidence) fields.push('비용 근거');
  if (target.alternatives !== now.alternatives) fields.push('대안');
  if (target.notices !== now.notices) fields.push('참고 사항');
  const visits = (Object.keys(now.visits) as (keyof typeof now.visits)[])
    .filter(key => target.visits[key] !== now.visits[key]);
  if (visits.length) {
    return '이전 일정과 달라요. 변경된 항목은 ' + [...visits, ...fields].join(' · ') + '입니다.';
  }
  if (fields.length) return '방문 일정은 복구됐어요. 달라진 항목은 ' + fields.join(' · ') + '입니다.';
  return '이전 일정으로 되돌렸어요.';
}

export async function saveStepEdit(trip: Itinerary, edit: StepEdit | Restore, selectedDay: number):
  Promise<{ updated: Itinerary; saved: SavedEdit }> {
  const stale = () => new StepEditError('최신 일정을 확인해 주세요.', true);
  const { id } = trip;
  if (edit.kind === 'restore') {
    if (trip.revision !== edit.revision) throw stale();
    const updated = await restoreLastEdit(id, edit.revision);
    return { updated, saved: { undo: null, message: '복구 결과를 확인하고 있어요.' } };
  }
  const result = (updated: Itinerary, message: string, focusId?: number) => {
    if (updated.id !== id) throw stale();
    return { updated, saved: { undo: restorePoint(trip, updated, selectedDay), message, focusId } };
  };
  if (edit.kind === 'reorder') {
    return result(await reorderSteps(id, edit.day, edit.ids, trip.revision), '방문 순서를 저장했어요.');
  }
  const old = edit.kind === 'add' ? undefined : trip.steps.find(s => s.id === edit.id);
  if (edit.kind === 'delete') {
    if (!old || old.reservation) throw stale();
    return result(await deleteStep(id, old.id, trip.revision), '장소를 뺀 일정을 저장했어요.');
  }
  const { day } = edit;
  if (edit.kind === 'move' && (!old || old.fixed || old.reservation)) throw stale();
  const updated = edit.kind === 'move' ? await moveStep(id, edit.id, day, trip.revision) : await addStep(id, day, edit.placeId, trip.revision);
  const step = edit.kind === 'move' ? updated.steps.find(s => s.id === edit.id && s.dayNumber === day)
    : updated.steps.find(s => s.dayNumber === day && s.place?.id === edit.placeId && !trip.steps.some(t => t.id === s.id));
  if (!step || updated.id !== id) throw stale();
  const order = idsFor(updated, day);
  const focusId = step.id;
  const label = step.place ? displayName(step.place) : '장소';
  const message = `${day}일차 ${order.indexOf(focusId) + 1}번째 · ${label} 저장됨`;
  return result(updated, message, focusId);
}
