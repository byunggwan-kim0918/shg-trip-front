'use client';

import { useLayoutEffect, useRef } from 'react';
import useScrollScene from './useScrollScene';

const CHAT_STOPS = [.11, .33, .55, .77];

export default function useChatMotion(city: string) {
  const messagesRef = useRef<HTMLOListElement>(null);
  const offsets = useRef<number[]>([]);
  const activeScene = useRef(0);
  const scroll = useScrollScene(CHAT_STOPS);
  const { scene } = scroll;

  useLayoutEffect(() => {
    const list = messagesRef.current;
    if (!list) return;
    const rows = Array.from(list.querySelectorAll('li'));
    const measure = () => {
      const bottom = list.offsetHeight;
      offsets.current = rows.map(row => bottom - row.offsetTop - row.offsetHeight);
      list.style.setProperty('--remaining', `${offsets.current[activeScene.current] ?? 0}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    rows.forEach(row => observer.observe(row));
    observer.observe(list);
    return () => observer.disconnect();
  }, [city]);

  useLayoutEffect(() => {
    activeScene.current = scene;
    messagesRef.current?.style.setProperty('--remaining', `${offsets.current[scene] ?? 0}px`);
  }, [scene]);

  return { ...scroll, messagesRef };
}
