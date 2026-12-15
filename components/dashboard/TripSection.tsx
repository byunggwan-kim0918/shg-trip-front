import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import styles from './itineraryList.module.css';

interface Props {
  label: string;
  carousel: boolean;
  count: number;
  children: ReactNode;
}

export default function TripSection({ label, carousel, count, children }: Props) {
  const row = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ prev: false, next: false });

  useEffect(() => {
    const el = row.current;
    if (!carousel || !el) return;
    const update = () => {
      const prev = el.scrollLeft > 1;
      const next = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      setEdges(old => old.prev === prev && old.next === next ? old : { prev, next });
    };
    const observer = new ResizeObserver(update);
    observer.observe(el);
    el.addEventListener('scroll', update, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', update);
    };
  }, [carousel, count]);

  function move(direction: number) {
    const el = row.current;
    const card = el?.firstElementChild;
    if (!el || !card) return;
    const gap = parseFloat(getComputedStyle(el).columnGap);
    const step = card.getBoundingClientRect().width + gap;
    const page = Math.max(1, Math.floor((el.clientWidth + gap + 1) / step));
    el.scrollBy({ left: direction * page * step, behavior: 'auto' });
  }

  return (
    <section className={styles.section} aria-label={label || '여행 목록'}>
      {label && (
        <div className={styles.sectionHeading}>
          <h2>{label}</h2>
          {carousel && (edges.prev || edges.next) && (
            <div className={styles.controls}>
              <button type="button" aria-label={label + ' 이전'} disabled={!edges.prev} onClick={() => move(-1)}>
                <ChevronLeft size={17} aria-hidden />
              </button>
              <button type="button" aria-label={label + ' 다음'} disabled={!edges.next} onClick={() => move(1)}>
                <ChevronRight size={17} aria-hidden />
              </button>
            </div>
          )}
        </div>
      )}
      <div ref={row} className={carousel ? styles.rail : styles.list}>{children}</div>
    </section>
  );
}
