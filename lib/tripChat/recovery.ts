import type { TripChat } from '@/lib/types/tripChat';
import { resolveParticles } from '@/lib/utils/text';

// 실패 문장에 여행자의 입력이 포함될 수 있어 같은 탭의 다음 화면에만 전달한다.
type Failure = { chatId: string | null; jobId: string; reason: string; expires: number };
let pending: Failure | null = null;

export function rememberFailure(chatId: string | null, jobId: string, message: string) {
  pending = { chatId, jobId, reason: resolveParticles(message), expires: Date.now() + 60_000 };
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

export function failureReason(failure: Failure, chat: TripChat | null) {
  if (chat && failure.chatId && failure.chatId !== chat.id) return null;
  if (!chat || !hasTripInput(chat)) return '이전 여행 메모를 불러올 수 없어요. 여행 조건을 다시 입력해 주세요.';
  if (!failure.chatId) return null;
  if (chat.jobId && chat.jobId !== failure.jobId) return null;
  return failure.reason;
}
