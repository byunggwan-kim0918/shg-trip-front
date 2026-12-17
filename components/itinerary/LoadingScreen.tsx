'use client';

import { useContext, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { TripReadyContext } from '@/components/layout/TripLayout';
import { withMemoLabels } from '@/components/trip-chat/questionCopy';
import ConfirmedTripNotes, { type TripNote } from '@/components/trip-chat/ConfirmedTripNotes';
import GenerationScene, { ReceivedItinerary, stages, type GenerationStage, type StreamStep } from './GenerationScene';
import { useItineraryStore } from '@/lib/stores/useItineraryStore';
import { fetchGenerationQuota, fetchItinerary, isUnbilledBlocked } from '@/lib/data/itineraryService';
import { archiveTripChat, fetchCurrentTripChat } from '@/lib/data/tripChatService';
import { isEnrichValidationError, enrichErrorFocus } from '@/lib/constants/enrichErrors';
import { ACTIVE_CHAT_KEY, ACTIVE_JOB_KEY, NEW_TRIP_JOB_KEY } from '@/lib/constants/newTrip';
import { rememberFailure } from '@/lib/tripChat/recovery';
import ErrorState from '@/components/common/ErrorState';
import ConditionalConnections, { type ConditionalConnection } from './ConditionalConnections';
import { ROUTES } from '@/lib/routes';
import { loginHrefFor } from '@/components/auth/GuestLoginLink';

const SESSION_KEY = ACTIVE_JOB_KEY;

/** 대화 확인 화면이 막 시작한 작업. 한 번 읽으면 지운다. */
function takeNewJob(): { jobId: string; chatId: string | null; notes: TripNote[] } | null {
  try {
    const raw = sessionStorage.getItem(NEW_TRIP_JOB_KEY);
    sessionStorage.removeItem(NEW_TRIP_JOB_KEY);
    const job = raw ? (JSON.parse(raw) as { jobId?: unknown; chatId?: unknown; notes?: unknown }) : null;
    if (!job || typeof job.jobId !== 'string') return null;
    return {
      jobId: job.jobId,
      chatId: typeof job.chatId === 'string' ? job.chatId : null,
      notes: Array.isArray(job.notes) ? job.notes.filter(isTripNote) : [],
    };
  } catch {
    return null;
  }
}

function isTripNote(note: unknown): note is TripNote {
  if (!note || typeof note !== 'object') return false;
  const { label, value, notes } = note as Partial<TripNote>;
  return typeof label === 'string' && typeof value === 'string'
    && Array.isArray(notes) && notes.every((item) => typeof item === 'string');
}

// 이벤트가 뜸한 작업도 연결을 유지한 뒤 같은 작업 번호로 결과를 조회한다.
const STALL_TIMEOUT_MS = 150_000;
const MAX_RECONNECT_ATTEMPTS = 3;

function isStage(stage: unknown): stage is GenerationStage {
  return typeof stage === 'string' && Object.hasOwn(stages, stage);
}

export default function LoadingScreen({ countries }: { countries: Record<string, string> }) {
  const router = useRouter();
  const { setCurrentItinerary } = useItineraryStore();
  const showResult = useContext(TripReadyContext);
  const [stage, setStage] = useState<GenerationStage>('CONNECTING');
  const [reconnecting, setReconnecting] = useState(false);
  const [failedResult, setFailedResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // "조건 수정"으로 돌아갈 때 강조할 항목을 정한다(UNREALISTIC_BUDGET 등).
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [conditionalConnections, setConditionalConnections] = useState<ConditionalConnection[]>([]);
  const [streamedDays, setStreamedDays] = useState<Record<number, StreamStep[]>>({});
  const [trip, setTrip] = useState<{ id: string; chatId: string | null; notes: TripNote[] } | null>(null);
  const [progress, setProgress] = useState(0);
  const startedRef = useRef(false);
  const aliveRef = useRef(true);
  const esRef = useRef<EventSource | null>(null);
  const completedRef = useRef(false);
  const stallTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // 저장 관문 거부(PLANNING_011)로 미차감 한도에 닿으면 확인 화면으로 보내도 만들 수 없다. null은 확인 중이다.
  const [retryBlocked, setRetryBlocked] = useState<boolean | null>(false);
  const reconnectAttemptsRef = useRef(0);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      esRef.current?.close();
      if (stallTimerRef.current !== null) clearTimeout(stallTimerRef.current);
      if (reconnectTimerRef.current !== null) clearTimeout(reconnectTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    const run = () => {
      if (!aliveRef.current) return;
      const job = takeNewJob();
      if (job) {
        setTrip({ id: job.jobId, chatId: job.chatId, notes: job.notes });
        // 새로고침 시 재연결에 쓴다.
        sessionStorage.setItem(SESSION_KEY, job.jobId);
        if (job.chatId) sessionStorage.setItem(ACTIVE_CHAT_KEY, job.chatId);
        else sessionStorage.removeItem(ACTIVE_CHAT_KEY);
        connectToJob(job.jobId);
        return;
      }

      const savedJobId = sessionStorage.getItem(SESSION_KEY);
      if (savedJobId) {
        const chatId = sessionStorage.getItem(ACTIVE_CHAT_KEY);
        setTrip({ id: savedJobId, chatId, notes: [] });
        if (chatId) {
          // 다른 탭에서 새 여행을 시작한 경우 그 메모는 섞지 않는다.
          void fetchCurrentTripChat().then(withMemoLabels).then(chat => {
            if (aliveRef.current && chat?.id === chatId && chat.jobId === savedJobId) {
              setTrip({ id: savedJobId, chatId, notes: chat.summary.rows.filter(row => row.filled) });
            }
          }).catch(() => { /* 메모를 못 읽어도 일정은 계속 불러온다. */ });
        }
        reconnectToJob(savedJobId);
        return;
      }
      router.replace(ROUTES.newTrip);
    };

    // 개발 모드 StrictMode는 effect를 바로 정리했다가 다시 부른다. 정리 뒤에 연결해야 방금 연 스트림이 닫히지 않는다.
    void Promise.resolve().then(run);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function reconnectToJob(jobId: string) {
    if (!aliveRef.current) return;
    fetch(`/api/proxy/itineraries/generate/${jobId}/result`, { credentials: 'include' })
      .then(async (res) => {
        if (res.ok) {
          const body = await res.json() as { success: boolean; data: number };
          if (body.success) {
            await handleComplete(jobId, body.data);
            return;
          }
        }
        // 404면 아직 진행 중이다.
        connectToJob(jobId);
      })
      .catch(() => {
        connectToJob(jobId);
      });
  }

  function clearStallTimer() {
    if (stallTimerRef.current) clearTimeout(stallTimerRef.current);
    stallTimerRef.current = null;
  }

  function armStallTimer(jobId: string, eventSource: EventSource) {
    clearStallTimer();
    stallTimerRef.current = setTimeout(async () => {
      if (completedRef.current) return;
      completedRef.current = true;
      eventSource.close();
      try {
        const res = await fetch(`/api/proxy/itineraries/generate/${jobId}/result`, { credentials: 'include' });
        if (res.ok) {
          const body = await res.json() as { success: boolean; data: number };
          if (body.success) {
            await handleComplete(jobId, body.data);
            return;
          }
        }
      } catch { /* 아래 안내로 */ }
      if (!aliveRef.current || sessionStorage.getItem(SESSION_KEY) !== jobId) return;
      sessionStorage.removeItem(SESSION_KEY);
      setError('서버 응답이 오래 없어요. 일정이 완성되면 내 여행에 저장돼요.');
    }, STALL_TIMEOUT_MS);
  }

  function connectToJob(jobId: string) {
    if (!aliveRef.current) return;
    completedRef.current = false;
    const sseUrl = `/api/proxy/itineraries/generate/${jobId}/stream`;
    const eventSource = new EventSource(sseUrl, { withCredentials: true });
    esRef.current = eventSource;
    armStallTimer(jobId, eventSource);

    eventSource.addEventListener('progress', (e) => {
      armStallTimer(jobId, eventSource);
      try {
        const { stage, transferState, percentage } = JSON.parse(e.data) as {
          stage?: string; transferState?: string; percentage?: number;
        };
        if (typeof percentage === 'number' && percentage >= 0 && percentage <= 100) {
          setProgress(prev => Math.max(prev, Math.floor(percentage / 10) * 10));
        }
        const next = transferState === 'WAITING' || transferState === 'DEFERRED' ? `TRANSFER_${transferState}` : stage;
        if (isStage(next)) {
          setReconnecting(false);
          setStage(next);
        }
      } catch { /* 다음 정상 진행 이벤트를 기다린다. */ }
    });

    eventSource.addEventListener('step-stream', (e) => {
      armStallTimer(jobId, eventSource);
      try {
        const payload = JSON.parse((e as MessageEvent).data) as { dayNumber: number; steps: StreamStep[] };
        if (Number.isInteger(payload?.dayNumber) && payload.dayNumber > 0 && Array.isArray(payload.steps)) {
          const steps = payload.steps.filter(step => step && typeof step.name === 'string'
            && (step.nameKo == null || typeof step.nameKo === 'string')
            && (step.startTime == null || typeof step.startTime === 'string'));
          setReconnecting(false);
          setStreamedDays((prev) => ({ ...prev, [payload.dayNumber]: steps }));
        }
      } catch { /* 잘못된 페이로드 무시 */ }
    });

    // complete는 구조 일정이 확정된 시점이고 story는 결과 화면에서 비동기로 채워지므로 바로 이동한다.
    eventSource.addEventListener('complete', () => {
      setProgress(100);
      setStage('COMPLETE');
      setReconnecting(false);
      completedRef.current = true;
      clearStallTimer();
      eventSource.close();
      void openSavedTrip(jobId);
    });

    // story 이벤트가 화면 전환 전에 먼저 도착할 때를 위한 정리용 리스너.
    eventSource.addEventListener('story-ready', () => {
      eventSource.close();
    });
    eventSource.addEventListener('story-failed', () => {
      eventSource.close();
    });

    eventSource.addEventListener('error', (e) => {
      // 연결 끊김도 'error' 이름으로 들어오므로 본문 있는 서버 이벤트만 여기서 처리하고
      // 끊김은 onerror의 재연결로 넘긴다.
      if (!(e instanceof MessageEvent) || !e.data) return;
      completedRef.current = true;
      clearStallTimer();
      eventSource.close();
      let payload: { message?: string; errorCode?: string; conditionalConnections?: ConditionalConnection[] } | null = null;
      try {
        const raw = (e as MessageEvent).data;
        if (raw) payload = JSON.parse(raw);
      } catch { /* 본문이 JSON이 아니면 기본 문구 */ }
      setError(payload?.message?.trim() || '일정 생성 중 오류가 발생했습니다.');
      setErrorCode(payload?.errorCode ?? null);
      setConditionalConnections(Array.isArray(payload?.conditionalConnections) ? payload.conditionalConnections : []);
      if (payload?.errorCode === 'PLANNING_011') {
        setRetryBlocked(null);
        void fetchGenerationQuota()
          .then((q) => { if (aliveRef.current) setRetryBlocked(isUnbilledBlocked(q)); })
          .catch(() => { if (aliveRef.current) setRetryBlocked(false); });
      }
      if (sessionStorage.getItem(SESSION_KEY) === jobId) {
        sessionStorage.removeItem(SESSION_KEY);
        sessionStorage.removeItem(ACTIVE_CHAT_KEY);
      }
    });

    // 서버 complete 후 브라우저가 재연결을 시도할 때도 발화한다.
    eventSource.onerror = () => {
      if (completedRef.current) return;
      clearStallTimer();
      eventSource.close();
      // 서버는 작업을 계속 돌리고 다시 붙으면 기록을 재전송한다. 바로 실패로 끝내면 사용자가
      // "다시 시도"로 같은 일정을 한 번 더 생성해 쿼터를 두 번 쓴다.
      if (reconnectAttemptsRef.current < MAX_RECONNECT_ATTEMPTS) {
        reconnectAttemptsRef.current += 1;
        setReconnecting(true);
        reconnectTimerRef.current = setTimeout(() => reconnectToJob(jobId), 1500 * reconnectAttemptsRef.current);
        return;
      }
      setError('연결이 끊어졌어요. 내 여행에서 저장 여부를 먼저 확인하고, 저장되지 않았다면 다시 시도해 주세요.');
      sessionStorage.removeItem(SESSION_KEY);
    };
  }

  // 저장이 끝났으므로 재시도할 때도 새 작업을 만들지 않고 결과만 다시 조회한다.
  async function openSavedTrip(jobId: string) {
    setFailedResult(null);
    setReconnecting(false);
    setStage('COMPLETE');
    try {
      const res = await fetch(`/api/proxy/itineraries/generate/${jobId}/result`, { credentials: 'include' });
      if (res.ok) {
        const body = await res.json() as { success: boolean; data: number };
        if (body.success && Number.isSafeInteger(body.data) && body.data > 0) {
          await handleComplete(jobId, body.data);
          return;
        }
      }
    } catch { /* 아래에서 조회 재시도를 안내한다. */ }
    if (aliveRef.current) setFailedResult(jobId);
  }

  async function handleComplete(jobId: string, itineraryId: number) {
    setProgress(100);
    setStage('COMPLETE');
    setReconnecting(false);
    try {
      const itinerary = await fetchItinerary(itineraryId);
      if (!aliveRef.current || sessionStorage.getItem(SESSION_KEY) !== jobId) return;
      setCurrentItinerary(itinerary, 'generated');
      // 일정을 만든 대화만 보관한다. 그 사이 다른 탭에서 시작한 새 대화는 건드리지 않는다.
      const chatId = sessionStorage.getItem(ACTIVE_CHAT_KEY);
      if (chatId) void archiveTripChat(chatId).catch(() => {});
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(ACTIVE_CHAT_KEY);
      if (showResult) showResult(itineraryId);
      else router.replace(ROUTES.trip(itineraryId));
    } catch {
      if (aliveRef.current) setFailedResult(jobId);
    }
  }

  if (failedResult) {
    return (
      <div className="mx-auto grid min-h-[calc(100svh-7rem)] max-w-xl content-center gap-4 py-8">
        <h1 role="alert" className="text-2xl font-bold">저장한 일정을 열지 못했어요</h1>
        <div className="flex flex-wrap gap-4 text-base font-semibold text-accent">
          <button className="min-h-11" onClick={() => void openSavedTrip(failedResult)}>다시 불러오기</button>
          <button className="min-h-11" onClick={() => router.push(ROUTES.trips)}>내 여행 보기</button>
        </div>
        <ReceivedItinerary streamedDays={streamedDays} />
      </div>
    );
  }

  if (error) {
    // 생성 제한 중에도 품질 거부 사유를 보고 여행 조건을 수정할 수 있다.
    const isBlocked = errorCode === 'PLANNING_003' || errorCode === 'PLANNING_004' || retryBlocked === true;
    const guestQuotaUsed = errorCode === 'PLANNING_004';
    // 서버가 수정 항목을 알려준 경우에만 해당 위치로 이동한다.
    const isValidationError = isEnrichValidationError(errorCode);
    const focus = isValidationError ? enrichErrorFocus(errorCode) : null;
    const hasReview = conditionalConnections.length > 0;
    const pendingOnly = hasReview && conditionalConnections.every((c) => c.evidence === 'LOOKUP_INCOMPLETE');
    return (
      <div className="mx-auto grid min-h-[calc(100dvh-5rem)] w-full max-w-[1050px] content-center gap-8 px-4 py-8 sm:px-8">
        <ErrorState
          className="mx-auto w-full max-w-lg"
          title={hasReview ? '교통 확인이 필요한 검토안' : undefined}
          description={error}
          errorCode={errorCode ?? undefined}
          retryLabel={isValidationError || (errorCode === 'PLANNING_011' && (!pendingOnly || retryBlocked !== false)) ? '조건 수정' : '여행 메모 확인'}
          onRetry={errorCode !== 'PLANNING_011' && (isBlocked || retryBlocked === null) ? undefined : () => {
            if (trip && (isValidationError || errorCode === 'PLANNING_011')) {
              rememberFailure(trip.chatId, trip.id, error, errorCode);
            }
            router.replace(`${ROUTES.newTrip}${focus ? `?focus=${focus.toLowerCase()}` : ''}`);
          }}
          secondaryLabel={guestQuotaUsed ? '로그인하고 계속하기' : isBlocked ? '확인' : '내 여행 보기'}
          onSecondary={() => router.push(guestQuotaUsed ? loginHrefFor(ROUTES.newTrip) : ROUTES.trips)}
        >
          {hasReview && <ConditionalConnections connections={conditionalConnections} />}
          {trip && trip.notes.length > 0 && (
            <details className="mt-4 text-left text-sm text-text-2">
              <summary className="cursor-pointer py-2 font-semibold">요청한 여행 조건</summary>
              <ConfirmedTripNotes notes={trip.notes} />
            </details>
          )}
        </ErrorState>
        <ReceivedItinerary streamedDays={streamedDays} />
      </div>
    );
  }

  // 첫 프레임에 기본 사진을 그리면 메모에 든 여행지 사진으로 바뀌면서 깜빡인다.
  if (!trip) return null;
  return (
    <GenerationScene jobId={trip.id} countries={countries} notes={trip.notes} stage={stage}
      progress={progress} reconnecting={reconnecting} streamedDays={streamedDays} />
  );
}
