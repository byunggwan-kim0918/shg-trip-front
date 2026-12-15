import { Map as MapIcon, Route } from 'lucide-react';
import timeline from './timeline.module.css';
import styles from './workspace.module.css';

export function MapPlaceholder() {
  return (
    <div className="grid h-full w-full place-items-center bg-surface-2" aria-busy="true" aria-label="지도 불러오는 중">
      <MapIcon aria-hidden size={36} strokeWidth={1.3} className="text-muted-2/35" />
    </div>
  );
}

export default function ItinerarySkeleton() {
  return (
    <div className={`${styles.workspace} h-full overflow-hidden bg-card-bg lg:grid lg:grid-rows-[minmax(0,1fr)]`}
      data-trip-loading="" aria-busy="true" aria-label="일정 불러오는 중">
      <div className="mx-auto w-full max-w-[44rem] [container-type:inline-size] lg:max-w-none">
        <div className="h-[52px] lg:hidden" />
        <div className={timeline.navigation}>
          <div className={`${timeline.tabs} h-12 text-sm text-muted`} role="status">
            <Route size={16} className="text-accent" aria-hidden />
            일정 불러오는 중…
          </div>
          <div aria-hidden className={timeline.summary}>
            <div className="h-2.5 w-36 rounded bg-skeleton" />
          </div>
        </div>
        <div aria-hidden data-pending-visits="" className="px-3 pt-3 [container-type:inline-size] lg:px-[4%]">
          {[0, 1, 2, 3].map(i => (
            <div key={i} className={`${timeline.stop} min-h-36`}>
              <div className="flex flex-col items-center">
                <div className="mt-2 size-7 rounded-full bg-skeleton" />
                {i < 3 && <div className="mt-1 -mb-1 w-0.5 flex-1 bg-surface-3" />}
              </div>
              <div className={`${timeline.visit} relative min-w-0 flex-1`}>
                <div className="hidden @min-[25rem]:block">
                  <div className={timeline.time}><div className="mt-1.5 h-2.5 w-9 rounded bg-skeleton" /></div>
                </div>
                <div className={timeline.visitBody}>
                  <div className="min-w-0 flex-1 space-y-3.5 pt-1.5">
                    <div className="h-3.5 w-1/2 rounded bg-skeleton" />
                    <div className="h-2.5 w-5/6 rounded bg-skeleton" />
                    <div className="h-2.5 w-1/3 rounded bg-surface-3" />
                  </div>
                  <div className="size-[var(--photo-edge)] shrink-0 rounded-[10px] bg-surface-3" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div aria-hidden className="hidden lg:block"><MapPlaceholder /></div>
    </div>
  );
}
