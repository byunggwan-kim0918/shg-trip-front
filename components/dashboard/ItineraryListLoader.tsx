'use client';

import { useEffect } from 'react';
import { useItineraryStore } from '@/lib/stores/useItineraryStore';
import ErrorState from '@/components/common/ErrorState';
import ItineraryList from '@/components/dashboard/ItineraryList';
import styles from './itineraryList.module.css';

/** 목록과 같은 자리·크기의 골격. 스피너만 두면 불러온 뒤 화면 전체가 한 번에 바뀐다. */
function DashboardSkeleton() {
  return (
    <div className={styles.root} aria-busy="true" aria-label="내 여행을 불러오는 중">
      <div className={styles.toolbar}>
        <div className="h-8 w-28 rounded-lg shg-shimmer" />
        <div className="h-11 w-[94px] rounded-[10px] shg-shimmer" />
        <div className={`${styles.filters} h-11 items-center`}>
          {[24, 24, 36, 24].map((w, i) => <div key={i} className="h-3 rounded-sm shg-shimmer" style={{ width: w }} />)}
        </div>
        <div className={`${styles.search} shg-shimmer`} />
      </div>
      <div className={styles.spread}>
        <div className={styles.feature}>
          <div className={styles.print}>
            <div className={`${styles.cover} shg-shimmer`} />
            <div className="h-10" />
          </div>
          <div className={`${styles.copy} space-y-3`}>
            <div className="h-4 w-24 rounded-lg shg-shimmer" />
            <div className="h-7 w-3/4 rounded-lg shg-shimmer" />
            <div className="h-4 w-32 rounded-lg shg-shimmer" />
          </div>
        </div>
        <div>
          <div className={`${styles.sectionHeading} h-7 w-28 rounded-lg shg-shimmer`} />
          <div className={styles.list}>
            {[0, 1, 2].map(i => (
              <div key={i} className={styles.row}>
                <div className={`${styles.cover} shg-shimmer`} />
                <div className="space-y-3">
                  <div className="h-4 w-3/4 rounded-lg shg-shimmer" />
                  <div className="h-3 w-1/2 rounded-lg shg-shimmer" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** 내 여행 목록을 불러온 상태에 따라 골격·오류·목록을 고른다. 아직 못 불러온 빈 배열을 "일정 없음"으로 그리지 않는다. */
export default function ItineraryListLoader({ empty }: { empty: React.ReactNode }) {
  const { itineraries, listStatus, isLoading, loadItineraries } = useItineraryStore();

  useEffect(() => {
    void loadItineraries();
  }, [loadItineraries]);

  if (listStatus === 'error') {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <ErrorState
          className="w-full max-w-sm"
          title="내 여행을 불러오지 못했어요"
          description="잠시 후 다시 시도해주세요."
          onRetry={() => void loadItineraries()}
        />
      </div>
    );
  }

  // 빈 목록을 새로 고치는 중이면 방금 만든 일정이 들어올 수 있다. 확인 전에 빈 화면을 열면 쓰지 않을 대화가 생긴다.
  if (listStatus !== 'success' || (itineraries.length === 0 && isLoading)) {
    return <DashboardSkeleton />;
  }

  if (itineraries.length === 0) return <>{empty}</>;
  return <ItineraryList itineraries={itineraries} />;
}
