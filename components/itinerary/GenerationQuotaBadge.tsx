'use client';

import { AlertTriangle } from 'lucide-react';
import { isUnbilledBlocked, type GenerationQuota } from '@/lib/data/itineraryService';
import GuestLoginLink from '@/components/auth/GuestLoginLink';

/** ISO → "M월 D일" (한국어). */
function formatDate(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

/** ISO → "M월 D일 HH:mm". 24시간 창은 날짜만으로는 언제 풀리는지 알 수 없다. */
function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${formatDate(iso)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** quota가 null(조회 실패)이거나 회원에게 알릴 것이 없으면 렌더하지 않는다. */
export default function GenerationQuotaBadge({
  quota,
  className = '',
}: {
  quota: GenerationQuota | null;
  className?: string;
}) {
  if (!quota) return null;

  const blocked = !!quota.blockedUntil;
  const unbilledBlocked = isUnbilledBlocked(quota);
  const remaining = quota.remaining;
  const exhausted = quota.guest && remaining != null && remaining <= 0;
  const warn = blocked || unbilledBlocked || exhausted;
  const unbilledUsed = quota.unbilledUsed ?? 0;

  let text: string;
  if (blocked) {
    text = `입력 검증 반복 실패로 생성이 잠시 제한됐어요 · ${formatDateTime(quota.blockedUntil)} 이후 가능`;
  } else if (exhausted) {
    text = quota.limit == null ? '비회원 무료 생성 횟수를 모두 썼어요' : `무료로 만들 수 있는 ${quota.limit}회를 모두 썼어요 · 로그인하면 계속 만들 수 있어요`;
  } else if (unbilledBlocked) {
    const until = formatDateTime(quota.unbilledResetAt);
    text = `기준에 못 미친 생성이 24시간 안에 ${quota.unbilledLimit}번 나와 잠시 멈췄어요${until ? ` · ${until} 이후 가능` : ''}`;
  } else if (quota.nextAllowedAt) {
    const time = new Date(quota.nextAllowedAt).toLocaleTimeString('ko-KR', { hour12: false });
    text = `${time}부터 다시 만들 수 있어요`;
  } else if (quota.guest && remaining != null) {
    text = `비회원으로 ${remaining}번 더 만들 수 있어요`;
    // 기준에 못 미친 생성은 횟수를 쓰지 않지만 24시간 한도가 있어 하나라도 쌓이면 한도와 함께 알린다.
    if (unbilledUsed > 0 && quota.unbilledLimit) {
      text += ` · 기준 미달 ${unbilledUsed}회(${quota.unbilledLimit}회면 24시간 멈춤)`;
    }
  } else {
    return null;
  }

  return (
    <div
      className={`inline-flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] leading-relaxed ${
        warn ? 'rounded-xl bg-warn-bg px-3 py-2 font-semibold text-warn-fg' : 'text-muted'
      } ${className}`}
    >
      {warn && <AlertTriangle size={14} aria-hidden="true" />}
      {text}
      {quota.guest && (
        <GuestLoginLink className="underline underline-offset-2" label={exhausted ? '로그인하기' : '로그인'} />
      )}
    </div>
  );
}
