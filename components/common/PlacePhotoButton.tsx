'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { getPlacePhotos, type PlacePhoto } from '@/lib/data/itineraryService';
import type { Place } from '@/lib/types/itinerary';
import { displayName } from '@/lib/utils/placeName';
import { proxyImageUrl } from '@/lib/utils/imageUrl';
import PlaceFallbackArt from './PlaceFallbackArt';
import ImageCredit from './ImageCredit';

function photos(p: Awaited<ReturnType<typeof getPlacePhotos>>) {
  const seen = new Set<string>();
  const result: PlacePhoto[] = [];
  for (const item of [{ url: p.imageUrl, credit: p.imageCredit, license: p.imageLicense,
    sourceUrl: p.imageSourceUrl }, ...(p.images ?? [])]) {
    const url = proxyImageUrl(item.url);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    result.push({ ...item, url });
  }
  return result.slice(0, 7);
}

export default function PlacePhotoButton({ place, small = false, readOnly = false, compact = false }: {
  place: Place; small?: boolean; readOnly?: boolean; compact?: boolean;
}) {
  return <PhotoViewer key={JSON.stringify([place.id, place.imageUrl])} place={place} small={small} readOnly={readOnly} compact={compact} />;
}

function PhotoViewer({ place, small, readOnly, compact }: { place: Place; small: boolean; readOnly: boolean; compact: boolean }) {
  const name = displayName(place);
  const [items, setItems] = useState(() => photos(place));
  const [failed, setFailed] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const available = items.filter((p) => !failed.includes(p.url)).slice(0, 6);
  const first = available[0];
  const preserveRatio = first?.license === '공공누리 제3유형';
  const current = available[index % (available.length || 1)];
  const source = proxyImageUrl(current?.sourceUrl);
  const credit = [current?.credit, current?.license].filter(Boolean).join(' · ');
  const showGalleryFooter = status === 'loading' || status === 'error' || !current || available.length > 1;
  const move = (delta: number) => setIndex((n) => (n + delta + available.length) % available.length);
  const reject = (url: string) => setFailed((bad) => [...bad, url]);

  useEffect(() => {
    if (!open) return;
    if (!dialog.current?.open) dialog.current?.showModal();
    if (readOnly || status === 'done') return;
    const controller = new AbortController();
    getPlacePhotos(place.id, controller.signal).then((data) => {
      if (controller.signal.aborted) return;
      const gallery = photos(data);
      if (gallery.length) setItems(gallery);
      setFailed([]);
      setStatus('done');
    }).catch(() => {
      if (!controller.signal.aborted) setStatus('error');
    });
    return () => controller.abort();
  }, [open, place.id, readOnly, status]);

  return (
    <div className={`relative shrink-0 overflow-hidden rounded-[10px] ${small ? 'size-11' : compact ? 'size-[var(--photo-edge,56px)] sm:size-[var(--photo-edge,68px)]' : 'size-[72px]'}`}
      data-photo={!first ? 'art' : preserveRatio ? 'contain' : 'cover'}
      onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <button type="button" className={`h-full w-full disabled:cursor-default ${compact ? 'grid place-items-center text-muted-2 hover:bg-surface-hover hover:text-accent cursor-zoom-in focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent' : 'block'}`}
        disabled={readOnly && !first}
        title={first ? '사진 보기' : readOnly ? undefined : '장소 사진 확인'}
        aria-label={first ? `${name} 사진 보기` : `${name} 사진 확인`}
        onClick={() => {
          setIndex(0);
          if (!readOnly && status !== 'done') setStatus('loading');
          setOpen(true);
        }}>
        {first ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={first.url} alt={name} loading="lazy" decoding="async" referrerPolicy="no-referrer"
            className={preserveRatio ? 'h-full w-full object-contain' : 'h-full w-full object-cover'}
            onError={() => reject(first.url)} />
        ) : <PlaceFallbackArt category={place.category} className="h-full w-full" />}
      </button>
      {first && !compact && <ImageCredit credit={first.credit} license={first.license} sourceUrl={first.sourceUrl}
        size={small ? 'sm' : 'md'} className="bottom-1 right-1" />}
      {open && (
        <dialog ref={dialog} aria-label={`${name} 사진`} onClose={() => setOpen(false)}
          className="m-auto w-[min(92vw,680px)] rounded-2xl bg-card-bg text-foreground backdrop:bg-foreground/50"
          onKeyDown={(e) => {
            if (available.length < 2) return;
            if (e.key === 'ArrowLeft') move(-1);
            if (e.key === 'ArrowRight') move(1);
          }}>
          <div className="flex items-center justify-between gap-2 px-4 py-2">
            <strong className="truncate">{name}</strong>
            <button type="button" aria-label="사진 닫기" className="p-3" onClick={() => dialog.current?.close()}><X size={18} /></button>
          </div>
          {!current && (
            <div className="mx-4 flex items-center gap-3 rounded-xl bg-surface-3 p-3">
              <PlaceFallbackArt category={place.category} className="size-16 shrink-0 rounded-lg" />
              <p className="text-sm text-muted [overflow-wrap:anywhere]">{place.address || name}</p>
            </div>
          )}
          {current && (
            <figure>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img key={current.url} src={current.url} alt={`${name} 사진 ${index % available.length + 1}`}
                className="aspect-[3/2] max-h-[56dvh] w-full bg-surface-3 object-contain" decoding="async"
                referrerPolicy="no-referrer" onError={() => reject(current.url)} />
              {(credit || source) && (
                <figcaption className="flex flex-wrap gap-x-2 gap-y-1 break-words px-4 py-3 text-xs text-muted">
                  {credit && <span>{credit}</span>}
                  {source && <a className="underline" href={source} target="_blank" rel="noopener noreferrer">원본 보기</a>}
                </figcaption>
              )}
            </figure>
          )}
          {showGalleryFooter && <div className="flex min-h-14 items-center justify-center gap-4 px-3 text-sm" aria-live="polite">
            {status === 'loading' ? '사진 확인 중…' : status === 'error' || (!current && failed.length > 0) ? (
              <div className="flex flex-wrap items-center justify-center gap-x-3 py-2">
                {current ? '추가 사진을 불러오지 못했어요.' : '사진을 불러오지 못했어요.'}
                {!readOnly && <button type="button" className="min-h-10 font-semibold text-accent"
                  onClick={() => setStatus('loading')}>다시 시도</button>}
              </div>
            ) : !current ? '아직 등록된 사진이 없어요.' : available.length > 1 && <>
                <button type="button" className="p-3" aria-label="이전 사진" onClick={() => move(-1)}><ChevronLeft size={18} /></button>
                {index % available.length + 1} / {available.length}
                <button type="button" className="p-3" aria-label="다음 사진" onClick={() => move(1)}><ChevronRight size={18} /></button>
              </>}
          </div>}
        </dialog>
      )}
    </div>
  );
}
