'use client';

import { useEffect } from 'react';
import { useItineraryStore } from '@/lib/stores/useItineraryStore';
import ErrorState from '@/components/common/ErrorState';
import ItineraryList from '@/components/dashboard/ItineraryList';
import DashboardHeader from './DashboardHeader';
import styles from './itineraryList.module.css';
import DashboardSkeleton from './DashboardSkeleton';

/** 내 여행 목록을 불러온 상태에 따라 골격·오류·목록을 고른다. 아직 못 불러온 빈 배열을 "일정 없음"으로 그리지 않는다. */
export default function ItineraryListLoader({ empty }: { empty: React.ReactNode }) {
  const { itineraries, listStatus, isLoading, loadItineraries } = useItineraryStore();

  useEffect(() => {
    void loadItineraries();
  }, [loadItineraries]);

  if (listStatus === 'error') {
    return (
      <div className={styles.root}>
        <DashboardHeader />
        <div className="flex min-h-[60vh] items-center justify-center px-4">
          <ErrorState
            className="w-full max-w-sm"
            title="내 여행을 불러오지 못했어요"
            description="잠시 후 다시 시도해주세요."
            onRetry={() => void loadItineraries()}
          />
        </div>
      </div>
    );
  }

  // 빈 목록을 새로 고치는 중이면 방금 만든 일정이 들어올 수 있다. 확인 전에 빈 화면을 열면 쓰지 않을 대화가 생긴다.
  if (listStatus !== 'success' || (itineraries.length === 0 && isLoading)) {
    return <DashboardSkeleton />;
  }

  if (itineraries.length === 0) return (
    <div className={styles.root}>
      <DashboardHeader />
      {empty}
    </div>
  );
  return <ItineraryList itineraries={itineraries} />;
}
