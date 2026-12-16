import { prepareMapAssets } from '@/components/common/mapAssets';
import { useAppStore } from '@/lib/stores/useAppStore';
import { canPrepareMap, loadVector } from '@/components/common/mapResources';

export const desktopMap = '(min-width: 64rem)';

export function loadMapPanel() {
  const panel = import('./MapPanelInner');
  if (canPrepareMap()) void loadVector().catch(() => undefined);
  return panel;
}

export function prepareDetailMap() {
  if (!canPrepareMap()) return;
  void loadMapPanel().catch(() => undefined);
}

function canWarmList() {
  const { deviceMemory } = navigator as Navigator & { deviceMemory?: number };
  return window.matchMedia(desktopMap).matches && canPrepareMap() && (deviceMemory == null || deviceMemory > 2);
}

function warmMap() {
  if (!canWarmList()) return;
  void import('./MapPanelInner').catch(() => undefined);
  void loadVector().then(engine => {
    if (canWarmList()) engine.prepareWorkers();
  }).catch(() => undefined);
}

function warmAssets() {
  if (canWarmList()) prepareMapAssets(useAppStore.getState().theme === 'dark');
}

// 카드마다 경로를 요청하면 키보드 탐색만 해도 서버 요청이 늘어난다. 상세 화면의 공통 코드만 준비한다.
export function warmTrip() {
  if (!canWarmList()) return;
  warmMap();
  warmAssets();
  void import('./ResultLayout').catch(() => undefined);
}

export function scheduleMap() {
  if (!canWarmList()) return;
  let idle: number | undefined;
  const timer = window.setTimeout(() => {
    if (window.requestIdleCallback) idle = window.requestIdleCallback(warmMap);
    else warmMap();
  }, 600);
  // 첫 화면의 사진과 동시에 다운로드하지 않도록 공통 자료는 코드보다 늦게 준비한다.
  const assets = window.setTimeout(warmAssets, 1100);
  return () => {
    clearTimeout(assets);
    clearTimeout(timer);
    if (idle !== undefined) window.cancelIdleCallback(idle);
  };
}
