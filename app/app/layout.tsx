'use client';

import { useSelectedLayoutSegments } from 'next/navigation';
import AuthGuard from '@/components/auth/AuthGuard';
import TripLayout from '@/components/layout/TripLayout';
import DashboardSkeleton from '@/components/dashboard/DashboardSkeleton';
import ItinerarySkeleton from '@/components/itinerary/result/ItinerarySkeleton';

export default function MainLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {

  const [section, tripId] = useSelectedLayoutSegments();
  if (section === 'trips' && (tripId === 'new' || tripId === 'generating')) {
    return (
      <AuthGuard fallback={<div className="h-dvh bg-surface" aria-busy="true" aria-label="불러오는 중" />}>
        <TripLayout key={tripId}>{children}</TripLayout>
      </AuthGuard>
    );
  }
  if (section === 'trips' && !tripId) {
    return (
      <AuthGuard fallback={<TripsHome><DashboardSkeleton /></TripsHome>}>
        <TripsHome>{children}</TripsHome>
      </AuthGuard>
    );
  }
  return (
    <AuthGuard fallback={<TripLayout detail checking><ItinerarySkeleton /></TripLayout>}>
      <TripLayout key={tripId} detail>{children}</TripLayout>
    </AuthGuard>
  );
}

function TripsHome({ children }: { children: React.ReactNode }) {
  return (
    <main aria-label="메인 콘텐츠" className="shg-trip-main h-dvh overflow-y-auto bg-surface px-[clamp(16px,4.4vw,72px)] [scrollbar-gutter:stable]">
      {children}
    </main>
  );
}
