'use client';

import { useEffect, useState } from 'react';
import { failureLookupId } from '@/lib/tripChat/recovery';
import { fetchTripFailure, TripChatError } from '@/lib/data/tripChatService';
import type { TripChat, TripFailure } from '@/lib/types/tripChat';

type Result = { id: string; jobId: string; version: number; failure: TripFailure | null; error?: string; stale?: boolean };

/** 재접속 직전의 상담이나 같은 상담의 이전 작업을 새 작업과 섞지 않는다. */
export function useTripFailure(chat: TripChat | null) {
  const [result, setResult] = useState<Result | null>(null);
  const [attempt, setAttempt] = useState(0);
  const id = chat?.id;
  const version = chat?.version;
  const jobId = chat?.confirming === false ? failureLookupId(chat) : null;
  useEffect(() => {
    if (!id || !jobId || version == null) return;
    const controller = new AbortController();
    const { signal } = controller;
    const key = { id, jobId, version };
    void fetchTripFailure(id, version, jobId, signal).then(failure => {
      if (!signal.aborted) setResult({ ...key, failure });
    }).catch(error => {
      if (signal.aborted) return;
      const stale = error instanceof TripChatError && error.stale;
      setResult({ ...key, failure: null, stale, error: stale
        ? '여행 조건이 바뀌었어요. 최신 메모를 확인해 주세요.'
        : '이전 생성 결과를 확인하지 못했어요.' });
    });
    return () => controller.abort();
  }, [id, jobId, version, attempt]);

  const current = result && result.id === id && result.jobId === jobId && result.version === version ? result : null;
  return {
    failure: current?.failure ?? null,
    error: current?.error,
    stale: current?.stale,
    retry: () => { setResult(null); setAttempt(n => n + 1); },
    loading: !!jobId && !current,
  };
}
