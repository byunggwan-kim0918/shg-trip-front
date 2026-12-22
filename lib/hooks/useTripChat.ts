'use client';

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import {
  TripChatError, answerTripChat, archiveTripChat, cancelTripChatEdit, confirmTripChat, editTripChat,
  fetchCurrentTripChat, removeTripCondition, startTripChat,
} from '@/lib/data/tripChatService';
import { failureLookupId, failureReason, takeFailure } from '@/lib/tripChat/recovery';
import { canConfirmTripChat, initialTripChatState, tripChatReducer, type OutgoingAnswer } from '@/lib/tripChat/reducer';
import { NEW_TRIP_SENTENCE_KEY } from '@/lib/constants/newTrip';
import type { TripChat, TripChatAnswerKind, TripChatSlot, TripFailure } from '@/lib/types/tripChat';

/** 랜딩 문장으로 대화를 만드는 중 새로고침해도 같은 대화·같은 첫 답으로 이어지게 요청 id를 남긴다. */
const START_KEY = 'shg.tripChat.start';
const PENDING_POLL_MS = 1500;
// 서버는 30초가 지난 처리 중 표시를 무시한다. 그보다 길게 불러야 화면이 대기 상태에 갇히지 않는다.
const PENDING_TIMEOUT_MS = 40_000;
/** 백엔드 TripChatAnswerRequest.text 상한. 랜딩 입력창에는 길이 제한이 없다. */
const MAX_ANSWER_LENGTH = 700;

const BUTTON_LABEL: Record<Exclude<TripChatAnswerKind, 'text'>, string> = {
  unknown: '아직 모르겠어요',
  none: '정해둔 건 없어요',
};

function newId(): string {
  return crypto.randomUUID();
}

function readSession(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function startRequestFor(sentence: string | null): string {
  try {
    const saved = JSON.parse(readSession(START_KEY) ?? 'null') as { requestId: string; sentence: string | null } | null;
    if (saved && sentence && saved.sentence === sentence) return saved.requestId;
    const requestId = newId();
    sessionStorage.setItem(START_KEY, JSON.stringify({ requestId, sentence }));
    return requestId;
  } catch {
    return newId();
  }
}

export function clearTripChatStart() {
  try {
    sessionStorage.removeItem(START_KEY);
    sessionStorage.removeItem(NEW_TRIP_SENTENCE_KEY);
  } catch { /* 저장소가 막혀 있으면 남길 것도 없다 */ }
}

export function useTripChat(prefillOnly = false) {
  const [state, dispatch] = useReducer(tripChatReducer, initialTripChatState);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  const started = useRef(false);
  const inFlight = useRef(false);
  const [recovery, setRecovery] = useState<{ id: string; version: number; jobId: string | null; message: string } | null>(null);
  const [resumed, setResumed] = useState(false);

  const deliver = useCallback(async (chat: TripChat, answer: OutgoingAnswer) => {
    if (inFlight.current || chat.pending != null || chat.confirming) return false;
    inFlight.current = true;
    dispatch({ type: 'send', answer });
    try {
      const next = await answerTripChat(chat.id, {
        questionId: answer.questionId, clientTurnId: answer.clientTurnId, kind: answer.kind, text: answer.text,
      });
      dispatch({ type: 'sent', chat: next });
      return true;
    } catch (e) {
      const err = e instanceof TripChatError ? e : new TripChatError('답변을 보내지 못했어요. 다시 보내주세요.', null, 0);
      if (err.stale) {
        const latest = await fetchCurrentTripChat().catch(() => undefined);
        if (latest === null || (latest && latest.id !== chat.id)) {
          dispatch({ type: 'gone' });
          return false;
        }
        dispatch({ type: 'sendFailed', message: err.message, chat: latest ?? null });
        return false;
      }
      dispatch({ type: 'sendFailed', message: err.message });
      return false;
    } finally {
      inFlight.current = false;
    }
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      try {
        const sentence = prefillOnly ? null : readSession(NEW_TRIP_SENTENCE_KEY)?.trim().slice(0, MAX_ANSWER_LENGTH) || null;
        const failure = takeFailure();
        let chat = sentence ? null : await fetchCurrentTripChat();
        const message = !sentence && failure ? failureReason(failure, chat) : null;
        const requestId = startRequestFor(sentence);
        if (!chat) chat = await startTripChat(requestId);
        if (message) setRecovery({ id: chat.id, version: chat.version, jobId: failureLookupId(chat), message });
        dispatch({ type: 'loaded', chat });
        setResumed(!sentence && chat.history.length > 0);
        if (sentence && chat.status === 'ASKING' && chat.question && chat.history.length === 0) {
          await deliver(chat, {
            questionId: chat.question.id, clientTurnId: `${requestId}:first`, kind: 'text',
            text: sentence, display: sentence,
          });
        } else {
          clearTripChatStart();
        }
      } catch (e) {
        dispatch({ type: 'loadFailed', message: e instanceof Error ? e.message : '대화를 불러오지 못했어요.' });
      }
    })();
  }, [deliver, prefillOnly]);

  // 첫 답이 어느 경로로든 반영되면 랜딩 문장은 끝났다. 남기면 다음 "새 여행"이 같은 문장을 다시 보낸다.
  const answeredCount = state.chat?.history.length ?? 0;
  useEffect(() => {
    if (answeredCount > 0) clearTripChatStart();
  }, [answeredCount]);

  // 다른 탭에서 보낸 답이나 새로고침 전에 보낸 답을 정리하는 중이면 끝날 때까지 다시 불러온다.
  const serverPending = !!state.chat?.confirming || state.chat?.pending != null;
  const chatId = state.chat?.id;
  useEffect(() => {
    if (!serverPending || state.sending || !chatId) return;
    let stopped = false;
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      stopped = true;
      controller.abort();
      clearTimeout(timer);
      dispatch({ type: 'loadFailed', message: '처리 결과를 확인하지 못했어요. 다시 불러와 확인해 주세요.' });
    }, PENDING_TIMEOUT_MS);
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      const chat = await fetchCurrentTripChat(controller.signal).catch(() => undefined);
      if (stopped) return;
      if (chat === null || (chat && chat.id !== chatId)) {
        dispatch({ type: 'gone' });
        return;
      }
      if (chat && chat.version >= (stateRef.current.chat?.version ?? 0)) {
        dispatch({ type: 'refreshed', chat });
        if (!chat.confirming && chat.pending == null) return;
      }
      timer = setTimeout(poll, PENDING_POLL_MS);
    };
    timer = setTimeout(poll, PENDING_POLL_MS);
    return () => {
      stopped = true;
      controller.abort();
      clearTimeout(timer);
      clearTimeout(timeout);
    };
  }, [chatId, serverPending, state.sending]);

  const send = useCallback(async (questionId: string, kind: TripChatAnswerKind, text: string | null) => {
    const s = stateRef.current;
    if (!s.chat || s.sending || s.busy) return false;
    const retry = s.failed && s.failed.questionId === questionId && s.failed.kind === kind && s.failed.text === text;
    const display = kind === 'text' ? (text ?? '') : BUTTON_LABEL[kind];
    return deliver(s.chat, {
      questionId, kind, text, display, clientTurnId: retry && s.failed ? s.failed.clientTurnId : newId(),
    });
  }, [deliver]);

  const mutate = useCallback(async (run: (chat: TripChat) => Promise<TripChat>) => {
    const s = stateRef.current;
    if (!s.chat || s.busy || s.sending || s.chat.pending != null || s.chat.confirming || inFlight.current) return null;
    inFlight.current = true;
    dispatch({ type: 'busy' });
    try {
      const chat = await run(s.chat);
      const latest = stateRef.current.chat;
      if (!latest || latest.id !== s.chat.id || (latest.version > s.chat.version && (chat.id !== latest.id || chat.version <= latest.version))) {
        dispatch({ type: 'busyFailed', message: '변경된 여행 메모를 다시 확인해 주세요.' });
        return null;
      }
      dispatch({ type: 'done', chat });
      return chat;
    } catch (e) {
      const err = e instanceof TripChatError ? e : new TripChatError('잠시 후 다시 시도해주세요.', null, 0);
      if (!err.stale) {
        dispatch({ type: 'busyFailed', message: err.message });
        return null;
      }
      const latest = await fetchCurrentTripChat().catch(() => undefined);
      const shown = stateRef.current.chat;
      if (!shown || shown.id !== s.chat.id || (latest && latest.version < shown.version)) {
        dispatch({ type: 'busyFailed', message: err.message });
        return null;
      }
      if (latest === null || (latest && latest.id !== s.chat.id)) {
        dispatch({ type: 'gone' });
        return null;
      }
      dispatch({ type: 'busyFailed', message: err.message, chat: latest ?? null });
      // 다시 만들기 처리 중에는 이전 jobId가 남아 있을 수 있다. 충돌 후 그 작업을 다시 열지 않는다.
      return latest?.status === 'CONFIRMED' && !latest.confirming && latest.jobId && latest.jobId !== s.chat.jobId ? latest : null;
    } finally {
      inFlight.current = false;
    }
  }, []);

  const goBack = useCallback(() => mutate((chat) => {
    if (chat.back === 'CANCEL') return cancelTripChatEdit(chat.id, chat.version);
    return editTripChat(chat.id, chat.version, chat.back as TripChatSlot);
  }), [mutate]);

  const edit = useCallback((slot: TripChatSlot) => mutate((chat) => editTripChat(chat.id, chat.version, slot)), [mutate]);

  const restart = useCallback(async () => {
    const chat = await mutate(async () => {
      await archiveTripChat();
      clearTripChatStart();
      return startTripChat(newId());
    });
    if (chat) setResumed(false);
    return chat;
  }, [mutate]);

  const confirm = useCallback(async () => {
    const current = stateRef.current.chat;
    if (!current || current.generationProtocol !== 2 || !canConfirmTripChat(current)) return null;
    return mutate(async chat => {
      const submit = () => confirmTripChat(chat.id, chat.version);
      // 같은 출처의 탭끼리만 중복 전송을 줄인다. 최종 판정은 서버의 상담 버전과 잠금이 맡는다.
      if (typeof navigator === 'undefined' || !navigator.locks) return submit();
      return navigator.locks.request('trip-confirm-' + chat.id, { ifAvailable: true }, lock => {
        if (!lock) throw new TripChatError('다른 탭에서 생성 요청을 확인하고 있어요.', null, 409);
        return submit();
      });
    });
  }, [mutate]);

  const removeCondition = useCallback((id: string, failure: TripFailure, conditionId: string) => {
    const chat = stateRef.current.chat;
    if (!chat || chat.generationProtocol !== 2 || chat.id !== id || chat.status !== 'CONFIRMED' || chat.version !== failure.chatVersion
      || failureLookupId(chat) !== failure.jobId || !conditionId
      || !failure.issues.some(item => item.id === conditionId && item.action === 'REMOVE')) return null;
    return mutate(() => removeTripCondition(id, failure.chatVersion, failure.jobId, conditionId));
  }, [mutate]);

  const failure = recovery && recovery.id === state.chat?.id && recovery.version === state.chat.version
    && !state.chat.confirming && recovery.jobId === failureLookupId(state.chat) ? recovery.message : null;
  return { state, failure, resumed, send, goBack, edit, restart, confirm, removeCondition };
}
