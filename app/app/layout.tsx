'use client';

import { useSelectedLayoutSegments } from 'next/navigation';
import AuthGuard from '@/components/auth/AuthGuard';
import Sidebar from '@/components/layout/Sidebar';
import Header from '@/components/layout/Header';
import TripCreationLayout from '@/components/layout/TripCreationLayout';
import Logo from '@/components/common/Logo';
import DashboardSkeleton from '@/components/dashboard/DashboardSkeleton';
import ItinerarySkeleton from '@/components/itinerary/result/ItinerarySkeleton';

/** 인증 전에는 로고와 레이아웃만 렌더링한다. 사이드바의 목록 요청은 세션 확인 뒤에 시작한다. */
function AppFrame({ detail, checking = false, children }: {
  detail: boolean;
  checking?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-dvh overflow-hidden bg-surface">
      {checking ? (
        <div aria-hidden className={`hidden shrink-0 border-r border-sidebar-border md:block ${detail
          ? 'w-52 bg-sidebar-bg' : 'w-[clamp(208px,17vw,240px)] bg-surface-2'}`}>
          <div className="flex h-14 items-center gap-2 px-3.5 text-[15px] font-extrabold tracking-[-0.02em]">
            <Logo /> SHG trip
          </div>
        </div>
      ) : <Sidebar compact={detail} />}
      <div className="flex min-w-0 flex-1 flex-col">
        {checking ? (
          <div aria-hidden className="flex h-14 shrink-0 items-center gap-2 border-b border-header-border bg-header-bg pl-[60px] text-[15px] font-bold md:hidden">
            <Logo size={26} /> SHG trip
          </div>
        ) : <Header />}
        <main aria-label="메인 콘텐츠" className={`shg-trip-main flex-1 overflow-y-auto ${detail
          ? 'min-h-0 bg-card-bg'
          : 'bg-surface px-4 py-5 [scrollbar-gutter:stable] md:px-7 md:py-6'}`}>
          {children}
        </main>
      </div>
    </div>
  );
}

export default function MainLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {

  const [section, tripId, nested] = useSelectedLayoutSegments();
  if (section === 'trips' && (tripId === 'new' || tripId === 'generating')) {
    return (
      <AuthGuard fallback={<div className="h-dvh bg-surface" aria-busy="true" aria-label="불러오는 중" />}>
        <TripCreationLayout key={tripId}>{children}</TripCreationLayout>
      </AuthGuard>
    );
  }
  const isItineraryDetail = section === 'trips' && !nested && tripId != null && /^\d+$/.test(tripId);

  const fallback = (
    <AppFrame detail={isItineraryDetail} checking>
      {isItineraryDetail ? <ItinerarySkeleton /> : <DashboardSkeleton />}
    </AppFrame>
  );
  return (
    <AuthGuard fallback={fallback}>
      <AppFrame detail={isItineraryDetail}>{children}</AppFrame>
    </AuthGuard>
  );
}
