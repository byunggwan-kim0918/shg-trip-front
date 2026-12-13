'use client';

import { useCallback, useLayoutEffect, useRef } from 'react';
import useScrollScene from './useScrollScene';

const TURN_LENGTH = .22;
const CHAT_STOPS = [0, 1, 2, 3].map(index => (index + .5) * TURN_LENGTH);

function smoothStep(value: number) {
  const x = Math.max(0, Math.min(value, 1));
  return x * x * (3 - 2 * x);
}

export default function useChatMotion(city: string) {
  const messagesRef = useRef<HTMLOListElement>(null);
  const offsets = useRef<number[]>([]);
  const current = useRef(0);

  const paint = useCallback((pin: HTMLDivElement, progress: number) => {
    current.current = progress;
    const turn = Math.min(CHAT_STOPS.length, progress / TURN_LENGTH);
    const from = Math.floor(turn);
    const fraction = smoothStep(turn - from);
    const start = offsets.current[from] ?? 0;
    const end = offsets.current[from + 1] ?? start;
    pin.style.setProperty('--turn', String(from + fraction));
    pin.style.setProperty('--progress', String(progress));
    messagesRef.current?.style.setProperty('--remaining', `${start + (end - start) * fraction}px`);
  }, []);

  const scroll = useScrollScene(CHAT_STOPS, paint);
  const { pinRef } = scroll;
  useLayoutEffect(() => {
    const list = messagesRef.current;
    const pin = pinRef.current;
    if (!list || !pin) return;

    // 말풍선의 줄 수가 달라져도 스크롤 중에는 위치를 다시 측정하지 않는다.
    const measure = () => {
      const bottom = list.offsetHeight;
      offsets.current = Array.from(list.querySelectorAll('li'), row => bottom - row.offsetTop - row.offsetHeight);
      paint(pin, current.current);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  }, [city, paint, pinRef]);

  return { ...scroll, messagesRef };
}
