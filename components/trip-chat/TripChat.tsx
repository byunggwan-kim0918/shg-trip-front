'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, List } from 'lucide-react';
import ErrorState from '@/components/common/ErrorState';
import PreviousExchange from '@/components/trip-chat/PreviousExchange';
import QuestionCard from '@/components/trip-chat/QuestionCard';
import TripSummary from '@/components/trip-chat/TripSummary';
import ThinkingBubble from '@/components/trip-chat/ThinkingBubble';
import HistoryModal from '@/components/trip-chat/HistoryModal';
import { useTripFailure } from '@/lib/hooks/useTripFailure';
import FailureDetails from './FailureDetails';
import PlanDraft from './PlanDraft';
import { destinationIdeas } from './travelIdeas';
import type { PlanPlaces } from '@/lib/trips/planPlaces';
import GenerationQuotaBadge from '@/components/itinerary/GenerationQuotaBadge';
import { useTripChat } from '@/lib/hooks/useTripChat';
import { useGenerationQuota } from '@/lib/hooks/useGenerationQuota';
import { ACTIVE_CHAT_KEY, ACTIVE_JOB_KEY, NEW_TRIP_JOB_KEY } from '@/lib/constants/newTrip';
import type { TripChatExchange, TripChatSlot } from '@/lib/types/tripChat';
import { ROUTES } from '@/lib/routes';
import { conversationTitle, displayQuestion, withMemoLabels } from './questionCopy';
import styles from './tripChat.module.css';

const quietButton =
  'inline-flex items-center gap-[7px] min-h-11 whitespace-nowrap py-[5px] text-sm text-muted transition-colors hover:text-foreground disabled:opacity-40 pointer-coarse:min-h-11';

const SLOTS: ReadonlySet<string> = new Set(['CITY', 'DATES', 'COMPANY', 'MOOD', 'TRANSPORT', 'ANCHORS', 'EXTRAS']);

export default function TripChat({ places }: { places: PlanPlaces }) {
  const params = useSearchParams();
  const focus = params.get('focus')?.toUpperCase();
  const city = params.get('city');
  const prefillCity = city && Object.hasOwn(places, city) ? city : null;
  const focusSlot = focus && SLOTS.has(focus) ? (focus as TripChatSlot) : null;
  const router = useRouter();
  const { state, failure, resumed, send, goBack, edit, restart, confirm, removeCondition } = useTripChat(!!prefillCity);
  const { quota, canGenerate, refetch } = useGenerationQuota();
  const [historyOpen, setHistoryOpen] = useState(false);
  // 확인 성공 뒤 화면을 옮기기 전까지 버튼이 다시 켜지면 같은 조건으로 생성이 한 번 더 시작된다.
  const [launching, setLaunching] = useState(false);
  const [activeJob] = useState(() => {
    try {
      return typeof window === 'undefined' ? null : {
        id: sessionStorage.getItem(ACTIVE_CHAT_KEY), jobId: sessionStorage.getItem(ACTIVE_JOB_KEY),
      };
    } catch {
      return null;
    }
  });
  const { sending, failed, notice } = state;
  const previous = useTripFailure(state.chat);
  const busy = state.busy || state.chat?.pending != null || !!state.chat?.confirming;
  const chat = useMemo(() => withMemoLabels(state.chat), [state.chat]);
  // 다른 항목을 수정하고 돌아와도 아직 보내지 않은 메모는 같은 여행에 남겨 둔다.
  const [draft, setDraft] = useState<{ chatId: string; text: string } | null>(null);

  const screenKey = chat ? `${chat.status}:${chat.question?.id ?? ''}` : '';
  const keepFocusScroll = !!focusSlot && chat?.status !== 'ASKING';
  useEffect(() => {
    const main = document.querySelector('main');
    if (!main || keepFocusScroll) return;
    // 가로로 눕힌 휴대폰과 긴 답변에서는 대화의 시작보다 다음 입력란을 먼저 보여준다.
    const frame = requestAnimationFrame(() => {
      // 메모의 선택 입력란 때문에 확인 화면 첫 줄이 화면 밖으로 밀리지 않게 한다.
      const field = main.querySelector('#question-title')?.closest('section')?.querySelector('form:not([data-optional])');
      const bottom = field ? field.getBoundingClientRect().bottom - main.getBoundingClientRect().bottom : 0;
      main.scrollTop = field ? Math.max(0, main.scrollTop + bottom + 24) : 0;
    });
    return () => cancelAnimationFrame(frame);
  }, [screenKey, keepFocusScroll]);

  if (state.phase === 'loading') {
    return (
      <div className="grid min-h-[50dvh] place-items-center" aria-busy="true" aria-label="대화를 불러오는 중">
        <ThinkingBubble />
      </div>
    );
  }
  if (state.phase === 'error' || !chat) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <ErrorState
          className="w-full max-w-sm"
          description={state.loadError ?? '대화를 불러오지 못했어요.'}
          retryLabel="다시 불러오기"
          onRetry={() => window.location.reload()}
        />
      </div>
    );
  }

  const asking = chat.status === 'ASKING' && chat.question !== null;
  const planNotes = chat.summary.rows.filter(row => row.filled);
  // 최종 확인에서는 수정 가능한 여행 메모 자체가 본문이다.
  const showSideNotes = asking && planNotes.length > 0;
  const question = displayQuestion(asking ? chat.question : null, showSideNotes);
  const sendingHere = question && sending?.questionId === question.id ? sending : null;
  // 보낸 답이 해석되는 동안에는 답한 질문 카드를 남기지 않고 내 답 + 대기 말풍선만 보인다.
  const waitingAnswer = sendingHere?.display ?? (question ? chat.pending : null);
  let exchange: TripChatExchange | null = null;
  if (question && waitingAnswer !== null) exchange = { question: question.title, answer: waitingAnswer };
  else if (question && question.kind !== 'EDIT' && chat.lastExchange) {
    exchange = { ...chat.lastExchange, question: conversationTitle(chat.lastExchange.question) };
  }

  const earlier = exchange && question?.kind !== 'EDIT' ? chat.history.at(waitingAnswer !== null ? -1 : -2) : null;
  const hasAnswers = chat.history.length > 0 || chat.summary.rows.some((row) => row.filled);
  const opening = question?.slot === 'CITY' && question.kind === 'BASE'
    && !question.lead && !chat.back && !exchange && !hasAnswers;

  const destination = planNotes.find(row => row.slot === 'CITY')?.value.split(' (')[0].trim();
  const memoTitle = `${destination && destination.length <= 12 ? destination : '이번'} 여행 메모`;
  const historyButton = hasAnswers && (
    <button type="button" className={`${quietButton} min-w-11 justify-center`} onClick={() => setHistoryOpen(true)} aria-label="답변 모아보기">
      <List size={16} aria-hidden="true" />
      <span className={question ? undefined : 'max-sm:sr-only'}>답변 모아보기</span>
    </button>
  );
  const firstPending = waitingAnswer !== null && !hasAnswers && !chat.back && question?.slot === 'CITY';
  const pendingCity = firstPending ? destinationIdeas.find(idea => idea.text === waitingAnswer)?.city : undefined;
  const conversationLayout = showSideNotes || firstPending ? styles.withNotes : styles.single;
  const announcement = waitingAnswer !== null ? '답변을 정리하고 있어요'
    : question ? [question.lead, question.title].filter(Boolean).join(' ')
      : memoTitle;

  const previousVersion = chat.generationProtocol !== 2;
  const onConfirm = async () => {
    if (previousVersion || launching || busy || previous.loading || previous.stale) return;
    setLaunching(true);
    const result = await confirm();
    if (result?.status === 'CONFIRMED' && !result.confirming && result.jobId) {
      try {
        sessionStorage.setItem(NEW_TRIP_JOB_KEY,
          JSON.stringify({ jobId: result.jobId, chatId: result.id, notes: withMemoLabels(result)?.summary.rows.filter(row => row.filled) ?? [] }));
      } catch { /* 저장이 막히면 생성 화면이 작업을 찾지 못하고 이 화면으로 돌려보낸다 */ }
      router.push(ROUTES.generating);
      return;
    }
    setLaunching(false);
    void refetch();
  };

  return (
    <div className={opening ? styles.opening : conversationLayout}>
      <div className="min-w-0">
        <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
        {previousVersion && !question && (
          <p role="status" className="mb-3 text-sm text-muted">
            여행 메모가 이전 버전입니다. 입력한 조건은 이 탭에 두고 새 탭에서 다시 확인해 주세요.
          </p>
        )}
        {previous.error && (
          <p role="status" className="mb-3 text-sm text-muted">
            {previous.error}
            <button type="button" className="ml-2 min-h-11 font-semibold text-accent"
              onClick={previous.stale ? () => window.location.reload() : previous.retry}>
              {previous.stale ? '새로고침' : '다시 확인'}
            </button>
          </p>
        )}
        {previous.failure ? (
          <FailureDetails key={chat.id + ':' + chat.version + ':' + previous.failure.jobId} result={previous.failure}
            disabled={previousVersion || busy || !!sending || launching}
            onEdit={slot => void edit(slot)}
            onRemove={id => { if (previous.failure) void removeCondition(chat.id, previous.failure, id); }} />
        ) : failure && (
          <aside role="alert" className="mb-5 border-l-2 border-accent pl-3 text-sm leading-relaxed text-text-2 [overflow-wrap:anywhere]">
            <p className="mb-1 font-semibold text-foreground">이전 생성 결과</p>
            {failure}
          </aside>
        )}
        {firstPending && <div aria-hidden="true" className="mb-6 h-11" />}
        {asking && (chat.back || hasAnswers) && (
          <nav aria-label="여행 입력 이동" className="mb-6 flex items-center justify-between gap-4">
            {chat.back ? (
              <button type="button" className={quietButton} onClick={() => void goBack()} disabled={busy || waitingAnswer !== null}>
                <ArrowLeft size={15} aria-hidden="true" />
                <span>{chat.back === 'CANCEL' ? '돌아가기' : '이전 답변'}</span>
              </button>
            ) : <span />}
            {historyButton}
          </nav>
        )}

        {/* 탈퇴 후 재가입해도 생성 횟수는 이어진다. 막힌 계정은 대화를 끝까지 하기 전에 알려야 한다. */}
        {asking && quota && !canGenerate && <GenerationQuotaBadge quota={quota} className="mb-5" />}

        {resumed && waitingAnswer === null && (
          <p className="mb-5 flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-xs text-muted">
            작성 중인 여행
            <button type="button" onClick={() => void restart()} disabled={previousVersion || busy || !!sending || launching} className="underline underline-offset-4 hover:text-foreground pointer-coarse:min-h-11">
              새로 시작
            </button>
          </p>
        )}

        {question ? (
          <>
            {earlier && (
              <div className={styles.earlier}>
                <PreviousExchange exchange={{ ...earlier, question: conversationTitle(earlier.question) }} />
              </div>
            )}
            {/* 보내는 중과 응답 뒤의 직전 교환은 같은 답이라 key가 같아 말풍선이 다시 튀어오르지 않는다. */}
            {exchange && <PreviousExchange key={`${exchange.question}|${exchange.answer}`} exchange={exchange} />}
            {waitingAnswer !== null ? (
              <ThinkingBubble />
            ) : (
              <QuestionCard
                key={`${question.id}:${failed?.questionId === question.id ? failed.clientTurnId : ''}`}
                opening={opening}
                question={opening && prefillCity && !question.prefill ? { ...question, prefill: prefillCity } : question}
                failed={failed}
                disabled={busy}
                onSend={(kind, text) => void send(question.id, kind, text)}
              />
            )}
            {notice && <p role="alert" className="mt-3 px-1 text-xs text-danger">{notice}</p>}
          </>
        ) : (
          <TripSummary
            chat={chat}
            title={memoTitle}
            previousRows={state.previousRows}
            historyButton={historyButton}
            note={draft?.chatId === chat.id ? draft.text : ''}
            onNoteChange={text => setDraft(text ? { chatId: chat.id, text } : null)}
            focusSlot={focusSlot}
            sending={sending}
            failed={failed}
            busy={previousVersion || busy || previous.loading || !!previous.stale}
            launching={launching}
            activeJob={!!activeJob && activeJob.id === chat.id && !!chat.jobId && activeJob.jobId === chat.jobId}
            notice={notice}
            quota={quota}
            canGenerate={canGenerate}
            onEdit={(slot) => void edit(slot)}
            onSend={(questionId, text) => send(questionId, 'text', text)}
            onConfirm={() => void onConfirm()}
          />
        )}

      </div>
      {(showSideNotes || pendingCity) && (
        <aside className={styles.side}>
          <PlanDraft rows={chat.summary.rows} places={places} pendingCity={pendingCity} />
        </aside>
      )}

      <HistoryModal
        open={historyOpen}
        chat={chat}
        busy={busy || !!sending || waitingAnswer !== null || launching}
        onClose={() => setHistoryOpen(false)}
        onRestart={() => {
          setHistoryOpen(false);
          void restart();
        }}
      />
    </div>
  );
}
