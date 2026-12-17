'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Undo2 } from 'lucide-react';
import AnswerComposer, { type AnswerComposerHandle } from '@/components/trip-chat/AnswerComposer';
import ExampleChips from '@/components/trip-chat/ExampleChips';
import SpeakerCard from '@/components/trip-chat/SpeakerCard';
import type { FailedAnswer } from '@/lib/tripChat/reducer';
import type { TripChatAnswerKind, TripChatQuestion } from '@/lib/types/tripChat';
import { rememberPhoto, settlePhoto } from './photoMotion';
import { destinationIdeas } from './travelIdeas';
import DepartureScene from './DepartureScene';
import DestinationIdeas from './DestinationIdeas';
import styles from './tripChat.module.css';

interface Props {
  opening: boolean;
  question: TripChatQuestion;
  failed: FailedAnswer | null;
  disabled: boolean;
  onSend: (kind: TripChatAnswerKind, text: string | null) => void;
}

const quietButton =
  'min-h-10 whitespace-nowrap text-sm text-muted transition-colors hover:text-foreground disabled:opacity-40 pointer-coarse:min-h-11';

export default function QuestionCard({ opening, question, failed, disabled, onSend }: Props) {
  const failedHere = failed && failed.questionId === question.id ? failed : null;
  const [text, setText] = useState(() => failedHere?.text ?? question.prefill ?? '');
  const [examplesOpen, setExamplesOpen] = useState(question.examplesOpen);
  const [draft, setDraft] = useState<string | null>(null);
  const photosRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<AnswerComposerHandle>(null);

  // 데스크톱에서만 새 질문 입력창에 포커스한다. 모바일은 키보드가 바로 올라와 질문을 가린다.
  useEffect(() => {
    if (window.matchMedia('(pointer: fine)').matches) composerRef.current?.focus();
  }, [question.id]);

  const busy = disabled;
  const canToggleExamples = question.examples.length > 0 && !question.examplesOpen;
  const tool = question.tool === 'UNKNOWN' ? { kind: 'unknown' as const, label: '아직 모르겠어요' }
    : question.tool === 'NONE' ? { kind: 'none' as const, label: '정해둔 건 없어요' } : null;

  const submit = () => {
    const value = text.trim();
    if (!value || busy) return;
    if (opening) {
      const choice = destinationIdeas.find(idea => idea.text === value);
      if (choice) rememberPhoto(choice.city, photosRef.current?.querySelector('[aria-pressed="true"] > span') ?? null);
    }
    setText('');
    onSend('text', value);
  };

  const pickExample = (answer: string) => {
    if (text.trim() && text !== answer) setDraft((previous) => previous ?? text);
    setText(answer);
    composerRef.current?.focus();
  };

  const toggleExamples = canToggleExamples && (
    <button type="button" className={`${quietButton} inline-flex items-center gap-1.5`} disabled={busy}
      aria-expanded={examplesOpen} onClick={() => setExamplesOpen((v) => !v)}>
      {examplesOpen ? '예시 접기' : opening ? '다른 예시' : '입력 예시'}
      <ChevronDown size={15} aria-hidden="true" className={examplesOpen ? 'rotate-180' : ''} />
    </button>
  );
  const examples = examplesOpen && !busy && <ExampleChips examples={question.examples} onPick={pickExample} />;

  const composer = (
    <>
      <AnswerComposer
        ref={composerRef}
        value={text}
        onChange={setText}
        onSubmit={submit}
        placeholder={opening ? '도시 이름이나 여행 계획' : question.placeholder ?? '답변 입력'}
        label="답변"
        hint={question.slot === 'DATES' && question.examples.includes(text) ? '입력란에만 넣었어요. 화살표를 누르면 전송돼요.' : null}
        disabled={busy}
      />
      {failedHere && <p role="alert" className="mt-2 text-sm leading-relaxed text-danger">{failedHere.message}</p>}
      {((!opening && canToggleExamples) || tool || draft) && (
        <div className="mt-1 flex flex-wrap items-center gap-x-5 px-1">
          {!opening && toggleExamples}
          {draft && (
            <button type="button" className={`${quietButton} inline-flex items-center gap-1.5`} disabled={busy} onClick={() => {
              setText(draft);
              setDraft(null);
              composerRef.current?.focus();
            }}>
              <Undo2 size={15} aria-hidden="true" />작성하던 내용 복원
            </button>
          )}
          {tool && (
            <button type="button" className={`${quietButton} ml-auto`} disabled={busy} onClick={() => onSend(tool.kind, null)}>
              {tool.label}
            </button>
          )}
        </div>
      )}
      {!opening && examples}
    </>
  );

  if (opening) {
    return (
      <>
        <section aria-labelledby="question-title">
          <DepartureScene />
          <h1 id="question-title" className={styles.title}><span ref={(node) => settlePhoto('invitation', node)}>{question.title}</span></h1>
          <div className={styles.firstInput}>{composer}</div>
          <p className="mt-3 text-center text-[13px] text-muted">현재 1박 이상 여행을 지원해요.</p>
        </section>
        <section className={styles.ideas} aria-label="여행지별 입력 예시">
          <div ref={photosRef}>
            <DestinationIdeas disabled={busy} value={text} onPick={pickExample} />
          </div>
          <div className={styles.moreExamples}>{toggleExamples}</div>
          {examples}
        </section>
      </>
    );
  }

  return (
    <SpeakerCard labelledBy="question-title">
      {question.lead && <p className="mb-2 text-[15px] leading-relaxed text-muted">{question.lead}</p>}
      <h1 id="question-title" className={styles.prompt}>{question.title}</h1>
      {['MOOD', 'ANCHORS'].includes(question.slot) && question.kind === 'EDIT' && (
        <p className="mt-2 text-sm text-muted">추가하거나 바꾸거나 뺄 내용만 적어 주세요. 반영된 내용은 여행 메모에서 확인하세요.</p>
      )}
      {question.description && <p className="mt-2 text-[15px] leading-relaxed text-muted">{question.description}</p>}
      <div className="mt-6">{composer}</div>
    </SpeakerCard>
  );
}
