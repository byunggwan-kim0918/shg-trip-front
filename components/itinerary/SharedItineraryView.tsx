'use client';

import { useState } from 'react';
import Link from 'next/link';
import { groupStepsByDay } from '@/lib/types/itinerary';
import type { Itinerary } from '@/lib/types/itinerary';
import TripWorkspace, { type WorkspaceView } from '@/components/itinerary/result/TripWorkspace';
import Logo from '@/components/common/Logo';

/** 일정 상세와 같은 작업 영역을 읽기 전용으로 보인다. */
export default function SharedItineraryView({ itinerary }: { itinerary: Itinerary }) {
  const [selectedDay, setSelectedDay] = useState(() => groupStepsByDay(itinerary.steps)[0]?.dayNumber ?? 1);
  const [selectedStepId, setSelectedStepId] = useState<number | null>(null);
  const [mobileView, setMobileView] = useState<WorkspaceView>('itinerary');

  return (
    <main className="h-[100dvh] overflow-y-auto bg-background lg:px-4 lg:py-3">
      <div className={`flex min-w-0 flex-col lg:h-full ${mobileView === 'map' ? 'min-h-full' : ''}`}>
        <TripWorkspace
          itinerary={itinerary}
          selectedDay={selectedDay}
          selectedStepId={selectedStepId}
          onDayChange={(day) => { setSelectedDay(day); setSelectedStepId(null); }}
          onSelectStep={setSelectedStepId}
          mobileView={mobileView}
          onMobileViewChange={setMobileView}
          readOnly
          // 이 링크가 없으면 공유받은 사람이 서비스로 들어올 길이 없다.
          eyebrow={(
            <Link href="/" className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-bold text-muted hover:text-foreground max-[374px]:hidden">
              <Logo size={18} /> SHG trip
            </Link>
          )}
          actions={(
            <Link
              href="/"
              className="inline-flex min-h-9 items-center rounded-lg bg-accent px-3 text-[13px] font-bold whitespace-nowrap text-accent-fg hover:bg-accent-hover pointer-coarse:min-h-11"
            >
              나도 만들기
            </Link>
          )}
        />
      </div>
    </main>
  );
}
