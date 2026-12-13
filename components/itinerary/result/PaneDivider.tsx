'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import styles from './workspace.module.css';

// 좁은 노트북에서도 양쪽 조작 영역이 남도록 각 창에 최소 폭을 확보한다.
const minimum = 384;
function upperLimit(width: number) {
  return Math.max(minimum, Math.min(820, width - 400));
}

export default function PaneDivider({ controls }: { controls: string }) {
  const handle = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; width: number } | null>(null);
  const [range, setRange] = useState({ value: 0, min: 0, max: 100 });

  useEffect(() => {
    const container = handle.current?.parentElement;
    const pane = document.getElementById(controls);
    if (!container || !pane) return;
    const observer = new ResizeObserver(() => {
      const width = container.clientWidth;
      if (!width || !pane.offsetWidth) return;
      const percent = (n: number) => Math.round(n * 100 / width);
      setRange({ value: percent(pane.offsetWidth), min: percent(minimum), max: percent(upperLimit(width)) });
    });
    observer.observe(container);
    observer.observe(pane);
    return () => observer.disconnect();
  }, [controls]);

  function resize(width?: number) {
    const container = handle.current?.parentElement;
    if (!container || !container.clientWidth) return;
    if (width == null) container.style.removeProperty('--plan-width');
    else {
      const px = Math.max(minimum, Math.min(upperLimit(container.clientWidth), width));
      container.style.setProperty('--plan-width', (px / container.clientWidth * 100) + '%');
    }
  }

  function begin(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !event.isPrimary) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    start.current = { x: event.clientX, width: document.getElementById(controls)!.offsetWidth };
  }

  return (
    <div ref={handle} className={styles.divider} role="separator" tabIndex={0}
      aria-orientation="vertical" aria-controls={controls} aria-label="일정과 지도 너비 조절"
      aria-valuenow={range.value} aria-valuemin={range.min} aria-valuemax={range.max}
      aria-valuetext={`일정 ${range.value}%, 지도 ${100 - range.value}%`}
      title="끌어서 너비 조절 · 두 번 눌러 초기화"
      onPointerDown={begin}
      onPointerMove={event => {
        if (start.current && event.currentTarget.hasPointerCapture(event.pointerId)) {
          resize(start.current.width + event.clientX - start.current.x);
        }
      }}
      onLostPointerCapture={() => { start.current = null; }}
      onDoubleClick={() => resize()}
      onKeyDown={event => {
        const current = document.getElementById(controls)?.offsetWidth;
        if (!current) return;
        switch (event.key) {
          case 'ArrowLeft': resize(current - 32); break;
          case 'ArrowRight': resize(current + 32); break;
          case 'Home': resize(minimum); break;
          case 'End': resize(Infinity); break;
          case 'Enter': resize(); break;
          default: return;
        }
        event.preventDefault();
      }}
    />
  );
}
