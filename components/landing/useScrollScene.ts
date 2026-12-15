'use client';

import { useEffect, useRef, useState } from 'react';

const STATIC_SCENE = '(prefers-reduced-motion: reduce), (max-height: 540px)';

export default function useScrollScene(stops: readonly number[]) {
  const sectionRef = useRef<HTMLElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState(0);

  useEffect(() => {
    const section = sectionRef.current;
    const pin = pinRef.current;
    if (!section || !pin) return;

    const staticScene = matchMedia(STATIC_SCENE);
    let frame = 0;
    let distance = 1;
    let lastScene = -1;
    let visible = false;

    const update = () => {
      frame = 0;
      const progress = staticScene.matches ? 1 : -section.getBoundingClientRect().top / distance;
      const next = stops.reduce((n, stop) => progress >= stop ? n + 1 : n, 0);
      if (lastScene !== next) {
        lastScene = next;
        setScene(next);
      }
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const measure = () => {
      distance = Math.max(1, section.offsetHeight - pin.offsetHeight);
      schedule();
    };
    const sync = () => {
      const active = visible && !staticScene.matches;
      pin.toggleAttribute('data-in-view', active);
      if (active) window.addEventListener('scroll', schedule, { passive: true });
      else window.removeEventListener('scroll', schedule);
      // 앵커 이동으로 한 구간을 건너뛸 때도 마지막 위치를 반영한다.
      schedule();
    };
    const viewport = new IntersectionObserver(entries => {
      visible = entries[entries.length - 1].isIntersecting;
      sync();
    });
    const sizes = new ResizeObserver(measure);
    sizes.observe(section);
    sizes.observe(pin);
    viewport.observe(section);
    staticScene.addEventListener('change', sync);
    measure();
    return () => {
      cancelAnimationFrame(frame);
      viewport.disconnect();
      sizes.disconnect();
      window.removeEventListener('scroll', schedule);
      staticScene.removeEventListener('change', sync);
    };
  }, [stops]);

  return { sectionRef, pinRef, scene };
}
