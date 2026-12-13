'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, MapPin } from 'lucide-react';
import { EXAMPLE_CHIPS, NEW_TRIP_SENTENCE_KEY } from '@/lib/constants/newTrip';
import { ROUTES } from '@/lib/routes';

export default function SentenceStart({ placeholder, showExamples = false }: { placeholder: string; showExamples?: boolean }) {
  const router = useRouter();
  const [sentence, setSentence] = useState('');

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          try {
            const text = sentence.trim() || (showExamples ? '' : placeholder);
            if (text) sessionStorage.setItem(NEW_TRIP_SENTENCE_KEY, text);
            else sessionStorage.removeItem(NEW_TRIP_SENTENCE_KEY);
          } catch {
            /* 저장이 막혀도 빈 입력으로 시작한다 */
          }
          router.push(ROUTES.newTrip);
        }}
        className="flex w-full flex-col gap-2.5 rounded-xl border-[1.5px] border-accent bg-card-bg p-3 focus-within:ring-2 focus-within:ring-accent/25 sm:flex-row sm:items-center sm:py-2 sm:pl-4 sm:pr-2"
      >
        <MapPin size={16} className="hidden shrink-0 text-accent-weak-fg sm:block" aria-hidden="true" />
        <input
          type="text"
          value={sentence}
          onChange={(e) => setSentence(e.target.value)}
          placeholder={placeholder}
          aria-label="여행 문장 입력"
          className="min-h-11 w-full min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-2"
        />
        <button
          type="submit"
          className="flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-[10px] bg-accent px-5 py-2.5 text-sm font-bold text-accent-fg transition-[filter,transform] hover:brightness-105 active:scale-[0.98]"
        >
          만들기 <ArrowRight size={14} aria-hidden="true" />
        </button>
      </form>
      {showExamples && (
        <div className="mt-2 flex flex-wrap justify-center gap-x-4">
          {EXAMPLE_CHIPS.map(({ label, sentence: example }) => (
            <button key={label} type="button" className="min-h-11 text-sm text-muted hover:text-accent"
              aria-pressed={sentence === example} onClick={() => setSentence(example)}>
              {label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
