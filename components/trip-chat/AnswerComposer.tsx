'use client';

import { forwardRef, useEffect, useId, useImperativeHandle, useRef } from 'react';
import { ArrowUp } from 'lucide-react';
import styles from './tripChat.module.css';

export interface AnswerComposerHandle {
  focus: () => void;
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  placeholder: string;
  label: string;
  disabled?: boolean;
  /** 입력창 아래 안내. 없으면 감춘다. */
  hint?: string | null;
  sendLabel?: string;
  variant?: 'chat' | 'note';
}

const MAX_LENGTH = 700;
const MAX_HEIGHT = 180;

/** Enter 전송, Shift+Enter 줄바꿈. 한글 조합 중 Enter는 조합 확정이라 보내지 않는다. */
const AnswerComposer = forwardRef<AnswerComposerHandle, Props>(function AnswerComposer(
  { value, onChange, onSubmit, placeholder, label, disabled = false, hint = null, sendLabel = '답변 보내기', variant = 'chat' },
  ref,
) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const inputId = useId();
  useImperativeHandle(ref, () => ({ focus: () => textareaRef.current?.focus() }), []);

  // 긴 답변을 쓰는 중에 창을 좁히거나 키보드를 열어도 전송 버튼까지 보이게 한다.
  useEffect(() => {
    const input = textareaRef.current;
    const form = input?.form;
    const main = form?.closest('main');
    if (!input || !form || !main) return;
    const viewport = window.visualViewport;
    const keepVisible = () => {
      if (document.activeElement !== input) return;
      const bounds = main.getBoundingClientRect();
      const limit = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
      const box = form.getBoundingClientRect();
      const overflow = box.bottom - Math.min(bounds.bottom, limit);
      if (overflow > 0) main.scrollTop += overflow + 14;
      else if (box.top < bounds.top) main.scrollTop += box.top - bounds.top - 14;
    };
    const observer = new ResizeObserver(keepVisible);
    observer.observe(form);
    observer.observe(main);
    viewport?.addEventListener('resize', keepVisible);
    input.addEventListener('focus', keepVisible);
    return () => {
      observer.disconnect();
      viewport?.removeEventListener('resize', keepVisible);
      input.removeEventListener('focus', keepVisible);
    };
  }, []);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    let width = -1;
    const resize = () => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [value, placeholder]);

  const canSend = !disabled && value.trim().length > 0;
  const isNote = variant === 'note';

  return (
    <form
      className={isNote ? styles.note : undefined}
      data-optional={isNote || undefined}
      onSubmit={(e) => {
        e.preventDefault();
        if (canSend) onSubmit();
      }}
    >
      <label className={isNote ? undefined : 'sr-only'} htmlFor={inputId}>{label}</label>
      <div className={styles.field}>
        <textarea
          id={inputId}
          ref={textareaRef}
          rows={1}
          value={value}
          maxLength={MAX_LENGTH}
          placeholder={placeholder}
          disabled={disabled}
          enterKeyHint="send"
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
              e.preventDefault();
              if (canSend) onSubmit();
            }
          }}
          className="w-full min-w-0 resize-none bg-transparent text-foreground outline-none placeholder:text-muted disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={!canSend}
          aria-label={sendLabel}
          className={isNote ? styles.addNote : 'grid size-11 shrink-0 place-items-center rounded-full bg-accent text-accent-fg transition-colors enabled:hover:bg-accent-hover enabled:active:scale-95 disabled:cursor-default disabled:bg-surface-3 disabled:text-muted-2 disabled:ring-1 disabled:ring-inset disabled:ring-card-border'}
        >
          {isNote ? sendLabel : <ArrowUp size={22} aria-hidden="true" />}
        </button>
      </div>
      {hint !== null && (
        <div className="mt-2 flex items-center justify-between gap-2.5 text-[11px] text-muted">
          <span>{hint}</span>
          <span className="hidden whitespace-nowrap sm:inline">Enter로 보내기</span>
        </div>
      )}
    </form>
  );
});

export default AnswerComposer;
