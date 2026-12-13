'use client';

import { useEffect, useRef, useState } from 'react';

const STATIC_SCENE = '(prefers-reduced-motion: reduce), (max-height: 540px)';

type Motion = (pin: HTMLDivElement, progress: number) => void;

export default function useScrollScene(stops: readonly number[], paint?: Motion) {
  const sectionRef = useRef<HTMLElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState(0);

  useEffect(() => {
    const section = sectionRef.current;
    const pin = pinRef.current;
    if (!section || !pin) return;
    const staticScene = matchMedia(STATIC_SCENE);
    let frame = 0;
    let dirty = true;
    let target = 0;
    let filtered = 0;
    let progress = 0;
    let previousTime = 0;
    let lastScene = -1;

    const update = (time: number) => {
      frame = 0;
      if (dirty) {
        dirty = false;
        const distance = Math.max(1, section.offsetHeight - pin.offsetHeight);
        const top = section.getBoundingClientRect().top;
        target = staticScene.matches ? 1 : Math.min(1, Math.max(0, -top / distance));
        if (!paint || staticScene.matches || lastScene < 0 || top > pin.offsetHeight || top < -section.offsetHeight) {
          filtered = progress = target;
        }
      }
      // 휠 입력과 화면 위치를 두 번에 나눠 보간하면 시작과 끝이 모두 부드럽다.
      if (Math.abs(target - progress) + Math.abs(target - filtered) > .0002) {
        const dt = previousTime ? Math.min(24, time - previousTime) : 1000 / 60;
        const weight = 1 - Math.exp(-dt / 48);
        filtered += (target - filtered) * weight;
        progress += (filtered - progress) * weight;
        previousTime = time;
        frame = requestAnimationFrame(update);
      } else {
        previousTime = 0;
        filtered = progress = target;
      }
      paint?.(pin, progress);
      const nextScene = stops.reduce((index, start) => (progress >= start ? index + 1 : index), 0);
      if (lastScene !== nextScene) {
        lastScene = nextScene;
        setScene(nextScene);
      }
    };

    const scheduleUpdate = () => {
      dirty = true;
      if (!frame) frame = requestAnimationFrame(update);
    };

    scheduleUpdate();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate);
    staticScene.addEventListener('change', scheduleUpdate);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      staticScene.removeEventListener('change', scheduleUpdate);
    };
  }, [stops, paint]);

  return { sectionRef, pinRef, scene };
}
