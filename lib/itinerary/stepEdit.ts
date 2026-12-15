import { addStep, deleteStep, moveStep, reorderSteps, StepEditError } from '@/lib/data/itineraryService';
import type { Itinerary } from '@/lib/types/itinerary';
import { displayName } from '@/lib/utils/placeName';

export type StepEdit =
  | { kind: 'reorder'; day: number; ids: number[] }
  | { kind: 'move'; id: number; day: number; position?: number }
  | { kind: 'add'; placeId: number; day: number; position?: number }
  | { kind: 'delete'; id: number };

export type SavedEdit = { changes?: string[]; undo: StepEdit | null; message: string; focusId?: number };

/** 저장 전후 서버가 반환한 값만 비교한다. 빠진 비용이나 이동 구간을 0으로 간주하지 않는다. */
export function editChanges(before: Itinerary, after: Itinerary): string[] {
  const changes: string[] = [];
  const old = new Map(before.steps.map(step => [step.id, step]));
  const amount = (n: number) => n.toLocaleString('ko-KR') + '원';
  const a = before.costSummary;
  const b = after.costSummary;
  if (a?.complete && b?.complete && a.total !== b.total) {
    changes.push(`여행 예상 비용 ${amount(a.total)} → ${amount(b.total)}`);
  } else if (a && b && a.complete !== b.complete) {
    changes.push(b.complete ? `여행 예상 비용 ${amount(b.total)}` : '비용을 알 수 없는 항목이 있어요.');
  }
  for (const step of after.steps) {
    const prev = old.get(step.id);
    old.delete(step.id);
    if (!step.place) continue;
    if (!prev) {
      changes.push(`${step.dayNumber}일차 ${displayName(step.place)} 추가${step.startTime ? ' · ' + step.startTime : ''}`);
      continue;
    }
    const fields: string[] = [];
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

// 버전 필드가 없는 API라 복구 직전 다른 기기의 순서·장소·확정 변경을 한 번 더 확인한다.
function visitKey(trip: Itinerary) {
  return JSON.stringify([trip.status, trip.startDate, trip.endDate, trip.steps.map(s => [
    s.id, s.dayNumber, s.stepOrder, s.place?.id, s.startTime, s.endTime, s.fixed, s.reservation, s.userNotes,
  ])]);
}

export function sameVisits(a: Itinerary, b: Itinerary) {
  return a.id === b.id && visitKey(a) === visitKey(b);
}

export async function saveStepEdit(trip: Itinerary, edit: StepEdit, undoing: boolean, active: () => boolean):
  Promise<{ updated: Itinerary; saved: SavedEdit; partial?: boolean }> {
  const stale = () => new StepEditError('최신 일정을 확인해 주세요.', true);
  const { id } = trip;
  if (edit.kind === 'reorder') {
    const updated = await reorderSteps(id, edit.day, edit.ids);
    const undo: StepEdit | null = undoing ? null : { kind: 'reorder', day: edit.day, ids: idsFor(trip, edit.day) };
    return { updated, saved: { undo, message: undoing ? '이전 순서로 저장했어요.' : '방문 순서를 저장했어요.' } };
  }
  const old = edit.kind === 'add' ? undefined : trip.steps.find(s => s.id === edit.id);
  const position = old && idsFor(trip, old.dayNumber).indexOf(old.id);
  if (edit.kind === 'delete') {
    if (!old || old.reservation) throw stale();
    const updated = await deleteStep(id, old.id);
    const undo: StepEdit | null = !undoing && old.place && !old.fixed
      ? { kind: 'add', placeId: old.place.id, day: old.dayNumber, position } : null;
    return { updated, saved: { undo, message: '장소를 뺀 일정을 저장했어요.' } };
  }
  const { day } = edit;
  if (edit.kind === 'move' && (!old || old.fixed || old.reservation)) throw stale();
  const updated = edit.kind === 'move' ? await moveStep(id, edit.id, day) : await addStep(id, day, edit.placeId);
  const step = edit.kind === 'move' ? updated.steps.find(s => s.id === edit.id && s.dayNumber === day)
    : updated.steps.find(s => s.dayNumber === day && s.place?.id === edit.placeId && !trip.steps.some(t => t.id === s.id));
  if (!step || updated.id !== id) throw stale();
  const order = idsFor(updated, day);
  const focusId = step.id;
  const label = step.place ? displayName(step.place) : '장소';
  const message = `${day}일차 ${order.indexOf(focusId) + 1}번째 · ${label} 저장됨`;

  // 추가/이동 위치는 서버가 정한다. 복구 시에만 원래 순서로 두 번째 저장이 필요할 수 있다.
  if (undoing && edit.position != null && edit.position !== order.indexOf(focusId)) {
    const ids = idsFor(trip, day);
    ids.splice(edit.position, 0, focusId);
    if (active() && ids.length === order.length && order.every(x => ids.includes(x))) {
      try {
        const restored = await reorderSteps(id, day, ids);
        return { updated: restored, saved: { undo: null, focusId, message: '원래 위치에 저장했어요.' } };
      } catch {
        // 첫 번째 저장은 성공했다. UI에 이전 스냅샷을 돌려놓거나 장소를 한 번 더 추가하지 않는다.
      }
    }
    return { updated, partial: true, saved: { undo: null, focusId, message: '장소는 저장됐어요. 순서를 확인해 주세요.' } };
  }
  const undo: StepEdit | null = undoing ? null : old
    ? { kind: 'move', id: step.id, day: old.dayNumber, position }
    : { kind: 'delete', id: step.id };
  return { updated, saved: { undo, focusId, message } };
}
