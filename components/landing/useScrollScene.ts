'use client';

import { useEffect, useRef, useState } from 'react';

const REVERSE_GAP_PX = 10;

export default function useScrollScene(stops: readonly number[]) {
  const sectionRef = useRef<HTMLElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState(0);

  useEffect(() => {
    const section = sectionRef.current;
    const pin = pinRef.current;
    if (!section || !pin) return;

    let isStatic = false;
    let visible = false;
    let lastScene = -1;
    let boundaries: number[] = [];
    let reverseGap = 0;

    const update = () => {
      const y = window.scrollY;
      // 경계를 막 넘긴 뒤 손가락이 조금 되돌아와도 전환을 다시 시작하지 않는다.
      const next = isStatic ? stops.length : boundaries.reduce((count, boundary, i) =>
        y >= boundary - (i < lastScene ? reverseGap : 0) ? count + 1 : count, 0);
      if (next === lastScene) return;
      lastScene = next;
      setScene(next);
    };

    const measure = () => {
      // 모션 설정과 화면별 레이아웃은 CSS에서만 결정한다.
      isStatic = getComputedStyle(pin).position !== 'sticky';
      const start = section.getBoundingClientRect().top + window.scrollY;
      const distance = Math.max(1, section.offsetHeight - pin.offsetHeight);
      boundaries = stops.map(stop => start + stop * distance);
      reverseGap = Math.min(REVERSE_GAP_PX, distance * .04);
      update();
      const active = visible && !isStatic;
      pin.toggleAttribute('data-in-view', active);
      if (active) window.addEventListener('scroll', update, { passive: true });
      else window.removeEventListener('scroll', update);
    };
    const viewport = new IntersectionObserver(entries => {
      visible = entries[entries.length - 1].isIntersecting;
      measure();
    });
    const sizes = new ResizeObserver(measure);
    sizes.observe(section);
    sizes.observe(pin);
    // 상단 안내가 나타나거나 사라지면 섹션 높이가 같아도 시작점이 바뀐다.
    sizes.observe(document.body);
    viewport.observe(section);
    return () => {
      viewport.disconnect();
      sizes.disconnect();
      window.removeEventListener('scroll', update);
    };
  }, [stops]);

  return { sectionRef, pinRef, scene };
}
