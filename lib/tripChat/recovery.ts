import type { TripChat } from '@/lib/types/tripChat';
import { resolveParticles } from '@/lib/utils/text';

// 실패 문장에 여행자의 입력이 포함될 수 있어 같은 탭의 다음 화면에만 전달한다.
type Failure = { chatId: string | null; jobId: string; reason: string; expires: number };
let pending: Failure | null = null;

export function rememberFailure(chatId: string | null, jobId: string, message: string, code?: string | null) {
  const reason = code === 'PLANNING_011' ? message : resolveParticles(message);
  pending = { chatId, jobId, reason, expires: Date.now() + 60_000 };
}

export function takeFailure() {
  const failure = pending;
  pending = null;
  return failure && failure.expires > Date.now() ? failure : null;
}

export function hasTripInput(chat: TripChat) {
  return chat.history.length > 0 || chat.summary.rows.some(row => row.filled)
    || !!chat.question?.prefill?.trim() || !!chat.pending || !!chat.lastExchange || !!chat.back || chat.status !== 'ASKING'
    || chat.question?.slot !== 'CITY' || chat.question.kind !== 'BASE';
}

/** 구버전은 실패한 작업의 번호도 jobId에 담는다. */
export function failureLookupId(chat: TripChat | null) {
  if (!chat || chat.status !== 'CONFIRMED' || chat.confirming || chat.pending != null) return null;
  return chat.failureJobId ?? chat.jobId;
}

export function failureReason(failure: Failure, chat: TripChat | null) {
  if (chat && failure.chatId && failure.chatId !== chat.id) return null;
  if (!chat || !hasTripInput(chat)) return '이전 여행 메모를 불러올 수 없어요. 여행 조건을 다시 입력해 주세요.';
  // 편집을 시작하거나 취소하면 같은 상담에도 이전 작업 번호가 남지 않는다.
  if (!failure.chatId || failureLookupId(chat) !== failure.jobId) return null;
  return failure.reason;
}
