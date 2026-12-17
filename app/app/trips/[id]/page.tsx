'use client';

import { useEffect, useLayoutEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useItineraryStore } from '@/lib/stores/useItineraryStore';
import { fetchItinerary } from '@/lib/data/itineraryService';
import { hasEnrichingPlaces, hasPendingStory } from '@/lib/types/itinerary';
import ResultLayout from '@/components/itinerary/result/ResultLayout';
import { prepareDetailMap } from '@/components/itinerary/result/warmMap';
import ItinerarySkeleton from '@/components/itinerary/result/ItinerarySkeleton';
import EmptyState from '@/components/common/EmptyState';
import { MapPinOff } from 'lucide-react';
import { ROUTES } from '@/lib/routes';

// story 문장과 승격 장소의 한국어 이름·소개는 생성 완료 뒤 비동기로 채워지므로 약 40초 동안 재조회한다.
const STORY_POLL_INTERVAL_MS = 2500;
const STORY_POLL_MAX_ATTEMPTS = 16;

export default function ItineraryDetailPage() {
  const params = useParams();
  const id = Number(params.id);
  return <ItineraryDetail key={id} id={id} />;
}

function ItineraryDetail({ id }: { id: number }) {
  const router = useRouter();
  const { currentItinerary, setCurrentItinerary, applyAsyncFill, setStoryPending, settleEnriching } =
    useItineraryStore();
  const validId = Number.isSafeInteger(id) && id > 0;
  const [failed, setFailed] = useState(false);
  const isTarget = currentItinerary?.id === id;
  const entryDay = Number(useSearchParams().get('day'));

  // 목록에서 고른 날은 진입 시에만 적용한다. 이후 사용자가 바꾼 날짜는 이야기 보강 중에도 유지한다.
  useLayoutEffect(() => {
    if (!isTarget || !Number.isSafeInteger(entryDay) || entryDay < 1) return;
    const state = useItineraryStore.getState();
    if (state.currentItinerary?.steps.some(step => step.dayNumber === entryDay)) {
      state.setSelectedDay(entryDay);
    }
  }, [isTarget, entryDay]);

  useEffect(() => {
    if (!validId || isTarget) return;
    let cancelled = false;
    fetchItinerary(id)
      .then((itin) => { if (!cancelled) setCurrentItinerary(itin); })
      .catch(() => { if (!cancelled) setFailed(true); });
    // 세션 확인과 일정 요청이 먼저 연결을 확보한 뒤 지도 코드를 병렬로 받는다.
    prepareDetailMap();
    return () => { cancelled = true; };
  }, [id, validId, isTarget, setCurrentItinerary]);

  // 사진은 장소 적재 때 정해져 생성 뒤에 채워지지 않으므로 story와 장소 보강만 기다린다.
  const storyPending = isTarget && hasPendingStory(currentItinerary);
  const waiting = storyPending || (isTarget && hasEnrichingPlaces(currentItinerary));
  useEffect(() => {
    setStoryPending(storyPending);
  }, [storyPending, setStoryPending]);
  useEffect(() => {
    if (!waiting) return;

    let attempts = 0;
    let revision = -1;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    const poll = async (): Promise<boolean> => {
      const before = useItineraryStore.getState();
      if (before.currentItinerary?.id !== id) return true;
      if (before.isEditingSteps || before.isSelectingAlternative) return false;
      if (revision !== before.fillRevision) {
        revision = before.fillRevision;
        attempts = 0;
      }

      const fresh = await fetchItinerary(id).catch(() => null);
      const current = useItineraryStore.getState();
      if (cancelled || current.currentItinerary?.id !== id) return true;
      if (current.fillRevision !== revision || current.isEditingSteps || current.isSelectingAlternative) return false;
      if (fresh && applyAsyncFill(fresh, revision)) {
        const merged = useItineraryStore.getState().currentItinerary;
        if (merged && !hasPendingStory(merged) && !hasEnrichingPlaces(merged)) return true;
      }
      attempts += 1;
      if (attempts < STORY_POLL_MAX_ATTEMPTS) return false;
      setStoryPending(false);
      settleEnriching();
      return true;
    };

    // 응답이 늦으면 앞선 조회가 나중에 도착해 끝난 이야기를 되돌리므로 한 번에 하나만 조회한다.
    // 이미 준비된 경우 사진·문장이 늦게 뜨지 않게 첫 회는 기다리지 않는다.
    const run = async () => {
      if (await poll() || cancelled) return;
      timer = setTimeout(run, STORY_POLL_INTERVAL_MS);
    };
    void run();

    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, [waiting, id, applyAsyncFill, setStoryPending, settleEnriching]);

  if (validId && !isTarget && !failed) {
    return <ItinerarySkeleton navigation />;
  }

  if (!validId || !isTarget) {
    return (
      <div className="flex min-h-full items-center justify-center p-4">
        <EmptyState
          icon={MapPinOff}
          title="일정을 찾을 수 없어요"
          description="삭제됐거나 주소가 잘못됐어요."
          actionLabel="내 여행으로 이동"
          onAction={() => router.push(ROUTES.trips)}
          className="w-full max-w-sm"
        />
      </div>
    );
  }

  return <ResultLayout />;
}
