import { createElement, useEffect, useState, type ComponentType } from 'react';

export const loadVector = () => import('./VectorBasemap');

export function canPrepareMap() {
  const { connection } = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  return !document.hidden && navigator.onLine && !connection?.saveData &&
    !['slow-2g', '2g', '3g'].includes(connection?.effectiveType ?? '');
}

// 각 모듈을 받는 즉시 그린다. 중첩된 Suspense 경계에서 캐시된 지도도 한 번 더 기다리는 것을 피한다.
export function clientMap<Props extends object>(
  load: () => Promise<{ default: ComponentType<Props> }>,
  fallback: ComponentType | null = null,
) {
  return function ClientMap(props: Props & { enabled?: boolean }) {
    const { enabled = true } = props;
    const [module, setModule] = useState<{ default: ComponentType<Props> }>();
    const [error, setError] = useState<Error>();
    useEffect(() => {
      if (!enabled || module) return;
      let active = true;
      load().then(result => {
        if (active) setModule(result);
      }, reason => {
        if (active) setError(reason);
      });
      return () => { active = false; };
    }, [enabled, module]);
    if (error) throw error;
    if (module) return createElement(module.default, props);
    return fallback && createElement(fallback);
  };
}
