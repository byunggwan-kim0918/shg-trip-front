import { useState } from 'react';
import type { TripFailure, TripChatSlot } from '@/lib/types/tripChat';

type Props = {
  result: TripFailure;
  disabled: boolean;
  onEdit: (slot: TripChatSlot) => void;
  onRemove: (id: string) => void;
};

const action = 'min-h-11 px-1 font-semibold text-accent hover:underline disabled:opacity-50';

// issue.text는 사유 설명이 아니라 요청한 조건 또는 이동 목적지다.
// 수정 가능 여부는 별도로 서버가 준 slot과 action을 따른다.
function reason(code: string) {
  switch (code) {
    case 'REQUIRED_NOT_FOUND':
    case 'WANT_NOT_FOUND': return '장소 정보를 확인할 수 없어요.';
    case 'REQUIRED_FOOD_MISSING':
    case 'WANT_FOOD_MISSING': return '이 메뉴를 제공하는 식당을 확인할 수 없어요.';
    case 'REQUIRED_NO_SLOT':
    case 'WANT_NO_SLOT': return '방문 조건에 맞는 시간을 찾지 못했어요.';
    case 'WANT_MISSING': return '이 요청을 일정에 반영하지 못했어요.';
    case 'WANT_TIME': return '요청한 시간대와 방문 시간이 달라요.';
    case 'TIMETABLE_UNVERIFIED': return '이곳까지 가는 교통편의 운행 시간을 확인할 수 없어요.';
    case 'LOOKUP_INCOMPLETE':
    case 'NOT_COVERED':
    case 'NO_EVIDENCE': return '이곳까지 가는 교통편을 확인할 수 없어요.';
    case 'CONFIRMED_NO_CONNECTION': return '해당 시간에 이용할 수 있는 교통편이 없어요.';
    default: return null;
  }
}

export default function FailureDetails({ result, disabled, onEdit, onRemove }: Props) {
  const [selected, setSelected] = useState<number | null>(null);
  const issues = result.issues.map(issue => ({ ...issue, reason: reason(issue.code) }));
  const visible = issues.filter(issue => issue.text?.trim() || issue.reason);
  const showMessage = visible.length < issues.length || visible.some(issue => !issue.reason);
  return (
    <section aria-label="이전 생성 결과" className="mb-5 text-sm leading-relaxed text-text-2 [overflow-wrap:anywhere]">
      <h2 className="font-semibold text-foreground">이전 생성 결과</h2>
      {visible.map(({ id, text, slot, action: choice, blocking, reason }, i) => (
        <div key={i + ':' + id} className="mt-3 border-l-2 border-card-border pl-3">
          <p><strong className="mr-2 text-accent">{blocking ? '수정 필요' : '참고'}</strong>{text || reason}</p>
          {text && reason && <p className="mt-1 text-muted">{reason}</p>}
          <div className="flex flex-wrap items-center gap-x-4">
            {id && choice === 'REMOVE' && selected === i ? (
              <>
                <span>이 조건만 뺄까요?</span>
                <button type="button" className={action} disabled={disabled} onClick={() => setSelected(null)}>취소</button>
                <button type="button" className={action} disabled={disabled}
                  onClick={() => { setSelected(null); onRemove(id); }}>빼기 확인</button>
              </>
            ) : (
              <>
                {slot && <button type="button" className={action} disabled={disabled} onClick={() => onEdit(slot)}>조건 수정</button>}
                {id && choice === 'REMOVE' && (
                  <button type="button" className={action} disabled={disabled} onClick={() => setSelected(i)}>이 조건만 빼기</button>
                )}
              </>
            )}
          </div>
        </div>
      ))}
      {visible.length > 0 ? (
        <details open={showMessage || undefined} className="text-xs text-muted">
          <summary className="cursor-pointer py-3">전체 안내</summary>
          <p className="whitespace-pre-line">{result.message}</p>
          {result.errorCode}
        </details>
      ) : <p className="mt-2 whitespace-pre-line">{result.message}</p>}
    </section>
  );
}
