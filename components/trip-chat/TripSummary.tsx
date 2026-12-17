'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import AnswerComposer, { type AnswerComposerHandle } from '@/components/trip-chat/AnswerComposer';
import ExampleChips from '@/components/trip-chat/ExampleChips';
import { TripAvatar } from '@/components/common/TripMascot';
import GenerationQuotaBadge from '@/components/itinerary/GenerationQuotaBadge';
import type { GenerationQuota } from '@/lib/data/itineraryService';
import { canConfirmTripChat, type FailedAnswer, type OutgoingAnswer } from '@/lib/tripChat/reducer';
import type { TripChat, TripChatFix, TripChatSlot } from '@/lib/types/tripChat';
import { ROUTES } from '@/lib/routes';
import { NOTE_PLACEHOLDER } from './questionCopy';

const EXTRA_QUESTION_ID = 'extra';

interface Props {
  chat: TripChat;
  title: string;
  previousRows: TripChat['summary']['rows'] | null;
  historyButton: ReactNode;
  note: string;
  onNoteChange: (text: string) => void;
  focusSlot: TripChatSlot | null;
  sending: OutgoingAnswer | null;
  failed: FailedAnswer | null;
  busy: boolean;
  /** 확인이 끝나 생성 화면으로 넘어가는 중 */
  launching: boolean;
  /** 이 브라우저에서 생성 화면이 연결 중인 작업이 있다 */
  activeJob: boolean;
  notice: string | null;
  quota: GenerationQuota | null;
  canGenerate: boolean;
  onEdit: (slot: TripChatSlot) => void;
  onSend: (questionId: string, text: string) => Promise<boolean>;
  onConfirm: () => void;
}

export default function TripSummary({
  chat, title, previousRows, historyButton, note, onNoteChange, focusSlot, sending, failed, busy, launching, activeJob,
  notice, quota, canGenerate, onEdit, onSend, onConfirm,
}: Props) {
  const fix = chat.summary.fixes[0] ?? null;
  const confirmed = chat.status === 'CONFIRMED' && !launching && !chat.confirming;
  const working = busy || launching || sending !== null;
  const focusRowRef = useRef<HTMLDivElement>(null);
  const focusEditRef = useRef<HTMLButtonElement>(null);
  const noteRef = useRef<AnswerComposerHandle>(null);
  const sendingNote = sending?.questionId === EXTRA_QUESTION_ID;
  const failedNote = failed?.questionId === EXTRA_QUESTION_ID ? failed : null;
  const hasDraft = note.trim().length > 0;
  // 생성 화면의 "조건 수정"으로 돌아오면 그 항목을 보이고 수정 버튼에 포커스한다.
  useEffect(() => {
    if (focusSlot === 'EXTRAS' && !focusRowRef.current) {
      noteRef.current?.focus();
      return;
    }
    focusRowRef.current?.scrollIntoView({ block: 'center' });
    focusEditRef.current?.focus({ preventScroll: true });
  }, [focusSlot]);

  return (
    <section aria-labelledby="question-title" className="shg-turn-in pb-3">
      <header className="flex items-center justify-between gap-3">
        <h1 id="question-title" className="flex items-center gap-2.5 text-[22px] leading-snug font-[670] text-foreground [overflow-wrap:anywhere] [--avatar-size:38px] sm:gap-3 sm:text-[28px] sm:[--avatar-size:46px]">
          <TripAvatar />
          {title}
        </h1>
        {historyButton}
      </header>
      {confirmed && (
        <p className="mt-3 rounded-[10px] bg-surface-3 px-3.5 py-2.5 text-xs leading-[1.6] text-muted">
          이미 일정 생성을 요청한 조건이에요.
          {activeJob && (
            <Link href={ROUTES.generating} className="ml-1.5 font-semibold text-accent-weak-fg underline underline-offset-4">
              만들고 있는 일정 보기
            </Link>
          )}
        </p>
      )}

      {chat.pending && (
        <p role="status" className="mt-4 text-sm text-muted [overflow-wrap:anywhere]">
          답변을 반영하고 있어요. <span className="text-foreground">{chat.pending}</span>
        </p>
      )}
      <dl className="mt-[23px]">
        {chat.summary.rows.map((row, i) => {
          const focused = row.slot === focusSlot;
          const previous = previousRows?.find(item => item.slot === row.slot);
          const changed = previous && (previous.value !== row.value || previous.filled !== row.filled);
          return (
            <div
              key={`${row.slot}|${row.value}`}
              ref={focused ? focusRowRef : undefined}
              style={changed ? undefined : { animationDelay: `${120 + i * 40}ms` }}
              className={`grid grid-cols-[4.75rem_minmax(0,1fr)_auto] items-baseline gap-2 border-b border-card-border py-2 text-[15px] leading-relaxed first:pt-0 sm:gap-[15px] ${
                changed ? 'shg-row-changed rounded-sm' : 'shg-rise-in'
              } ${focused ? 'rounded-lg bg-accent-soft/50 px-2' : ''}`}
            >
              <dt className="text-sm text-muted">{row.label}</dt>
              <dd className="min-w-0 text-foreground [overflow-wrap:anywhere]">
                {row.value}
                {changed && (
                  <details className="mt-1 text-xs text-muted">
                    <summary className="cursor-pointer py-2 text-accent">변경 전 {row.label} 보기</summary>
                    <p>{previous.value}</p>
                  </details>
                )}
                {row.notes.map((note) => (
                  <span key={note} className="mt-[3px] block text-xs leading-[1.7] text-muted">{note}</span>
                ))}
              </dd>
              <dd>
                <button
                  ref={focused ? focusEditRef : undefined}
                  type="button"
                  onClick={() => onEdit(row.slot)}
                  disabled={working}
                  aria-label={`${row.label} 수정`}
                  className="min-h-11 min-w-11 text-right text-sm font-medium text-accent transition-colors hover:underline disabled:opacity-40"
                >
                  수정
                </button>
              </dd>
            </div>
          );
        })}
      </dl>

      {fix && (
        <FixBlock
          key={`${fix.questionId}:${failed?.questionId === fix.questionId ? failed.clientTurnId : ''}`}
          fix={fix}
          sending={sending?.questionId === fix.questionId ? sending : null}
          failed={failed?.questionId === fix.questionId ? failed : null}
          disabled={working}
          onSend={(text) => onSend(fix.questionId, text)}
        />
      )}

      <AnswerComposer
        ref={noteRef}
        variant="note"
        label="그 밖에"
        placeholder={NOTE_PLACEHOLDER}
        value={note}
        onChange={onNoteChange}
        onSubmit={async () => {
          if (await onSend(EXTRA_QUESTION_ID, note.trim())) onNoteChange('');
        }}
        disabled={working}
        sendLabel={sendingNote ? '추가 중' : '추가'}
      />
      {failedNote && note.trim() === failedNote.text && <p role="alert" className="mt-2 text-sm text-danger">{failedNote.message}</p>}
      {!canGenerate && <GenerationQuotaBadge quota={quota} className="mt-4" />}
      <button
        type="button"
        onClick={onConfirm}
        disabled={!canConfirmTripChat(chat) || !canGenerate || working || hasDraft}
        aria-busy={launching || chat.confirming}
        className="mt-[19px] flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl bg-accent px-5 text-base font-[650] text-accent-fg transition-[filter,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:brightness-95 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:brightness-100"
      >
        {chat.confirming ? '생성 요청 확인 중…' : launching ? '요청 중…' : confirmed ? '일정 다시 만들기' : '일정 만들기'}
        <ArrowRight size={19} aria-hidden="true" />
      </button>
      {notice && (
        <p role="alert" className="mt-2.5 text-center text-xs leading-[1.6] text-danger">{notice}</p>
      )}
      {canGenerate && <GenerationQuotaBadge quota={quota} className="mt-3 w-full justify-center" />}
    </section>
  );
}

function FixBlock({ fix, sending, failed, disabled, onSend }: {
  fix: TripChatFix;
  sending: OutgoingAnswer | null;
  failed: FailedAnswer | null;
  disabled: boolean;
  onSend: (text: string) => Promise<boolean>;
}) {
  const [text, setText] = useState(failed?.text ?? '');
  return (
    <div className="mt-[19px] rounded-xl bg-surface-3 px-4 py-4">
      <p className="text-[15px] font-semibold text-foreground">{fix.title}</p>
      <p className="mt-1 text-xs leading-[1.7] text-muted">{fix.description}</p>
      <div className="mt-3">
        {!sending && <ExampleChips examples={fix.examples} onPick={setText} />}
        <AnswerComposer
          value={sending ? sending.display : text}
          onChange={setText}
          onSubmit={() => {
            const value = text.trim();
            setText('');
            void onSend(value);
          }}
          placeholder={fix.placeholder ?? '답변 입력'}
          label={fix.title}
          disabled={disabled}
          hint={sending ? '답변을 정리하고 있어요'
            : fix.slot === 'DATES' && fix.examples.includes(text) ? '입력란에만 넣었어요. 화살표를 누르면 전송돼요.' : null}
          sendLabel="보내기"
        />
        {failed && <p role="alert" className="mt-2 text-xs text-danger">{failed.message}</p>}
      </div>
    </div>
  );
}
