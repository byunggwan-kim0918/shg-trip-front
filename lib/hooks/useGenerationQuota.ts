'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { fetchGenerationQuota, isUnbilledBlocked, type GenerationQuota } from '@/lib/data/itineraryService';

/** 조회 실패 시 fail-open한다. 실제 차단은 백엔드가 강제한다. */
export function useGenerationQuota() {
  const [quota, setQuota] = useState<GenerationQuota | null>(null);
  const [loading, setLoading] = useState(true);

  const request = useRef(0);
  const refetch = useCallback(async () => {
    const id = ++request.current;
    setLoading(true);
    try {
      const data = await fetchGenerationQuota();
      if (id !== request.current) return;
      const now = Date.now();
      const until = Date.parse(data.nextAllowedAt ?? '');
      setQuota({
        ...data,
        nextAllowedAt: until > now ? data.nextAllowedAt : null,
        blockedUntil: Date.parse(data.blockedUntil ?? '') <= now ? null : data.blockedUntil,
      });
    } catch {
      if (id === request.current) setQuota(null);  // 배지는 숨기고 생성은 허용한다(백엔드가 최종 판정)
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, []);

  useEffect(() => { refetch(); }, [refetch]);

  // 서버가 알려 준 가장 이른 제한 해제 시점에 다시 확인한다. 지난 날짜로 재요청을 반복하지 않는다.
  useEffect(() => {
    if (!quota || loading) return;
    const now = Date.now();
    const reset = Date.parse(quota.unbilledResetAt ?? '');
    const dates = [quota.nextAllowedAt, quota.blockedUntil].map(value => Date.parse(value ?? ''));
    if (isUnbilledBlocked(quota) && reset > now) dates.push(reset);
    const next = Math.min(...dates.filter(Number.isFinite));
    if (!Number.isFinite(next)) return;
    const timer = window.setTimeout(refetch, Math.min(next - now + 100, 2_147_483_647));
    return () => window.clearTimeout(timer);
  }, [loading, quota, refetch]);

  const blocked = !!quota?.nextAllowedAt || !!quota?.blockedUntil || isUnbilledBlocked(quota);
  const exhausted = !!quota && quota.guest && quota.remaining !== null && quota.remaining <= 0;
  // quota가 null이면 true다(fail-open).
  const canGenerate = !loading && !blocked && !exhausted;

  return { quota, loading, canGenerate, blocked, exhausted, refetch };
}
