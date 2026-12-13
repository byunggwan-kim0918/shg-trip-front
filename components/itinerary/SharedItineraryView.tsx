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
    <main className="h-[100dvh] overflow-y-auto bg-surface">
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
          actions={(
            <>
              <Link href="/" aria-label="SHG trip" className="inline-flex min-h-9 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold text-text-2 hover:bg-surface-hover pointer-coarse:min-h-11">
                <Logo size={22} />
                <span className="hidden sm:inline">SHG trip</span>
              </Link>
              <Link
                href="/"
                className="inline-flex min-h-9 items-center rounded-lg bg-accent px-3 text-[13px] font-bold whitespace-nowrap text-accent-fg hover:bg-accent-hover pointer-coarse:min-h-11"
              >
                나도 만들기
              </Link>
            </>
          )}
        />
      </div>
    </main>
  );
}
