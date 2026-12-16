import { AlertCircle, RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';
import { resolveParticles } from '@/lib/utils/text';

interface Props {
  title?: string;
  description?: string;
  /** 예: GEN_TIMEOUT_504 */
  errorCode?: string;
  retryLabel?: string;
  onRetry?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
  className?: string;
  children?: ReactNode;
}

export default function ErrorState({
  title = '일정을 만들지 못했어요',
  description = '일정을 만드는 중에 문제가 생겼어요. 잠시 후 다시 시도하거나 조건을 조금 바꿔보세요.',
  errorCode,
  retryLabel = '다시 시도',
  onRetry,
  secondaryLabel,
  onSecondary,
  className = '',
  children,
}: Props) {
  const message = resolveParticles(description);
  const lines = errorCode === 'PLANNING_011'
    ? message.split(/(?<=다\.|요\.)\s+|\n+/).filter(Boolean)
    : [message];
  return (
    <div
      className={`rounded-xl border border-danger/30 bg-card-bg px-6 py-8 text-center ${className}`}
    >
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-danger/10 text-danger">
        <AlertCircle size={26} aria-hidden="true" />
      </div>
      <div className="text-[17px] font-extrabold tracking-[-0.02em] text-foreground">{title}</div>
      <div role="alert" className="mt-3 text-left space-y-2 break-keep text-sm leading-relaxed text-muted [overflow-wrap:anywhere]">
        {[...new Set(lines)].map((line, index) => (
          <p key={index} className={index === 0 ? 'text-text-2' : undefined}>{line}</p>
        ))}
      </div>
      {children}
      <div className="mt-5 flex flex-wrap justify-center gap-2.5">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-accent px-5 py-3 text-sm font-bold text-accent-fg transition-[filter] hover:brightness-105"
          >
            <RotateCcw size={14} aria-hidden="true" /> {retryLabel}
          </button>
        )}
        {secondaryLabel && onSecondary && (
          <button
            type="button"
            onClick={onSecondary}
            className="rounded-[10px] border border-card-border bg-card-bg px-5 py-3 text-sm font-semibold text-text-2 transition-colors hover:bg-surface-hover"
          >
            {secondaryLabel}
          </button>
        )}
      </div>
      {errorCode && (
        <details className="mt-3 text-xs text-muted">
          <summary className="cursor-pointer py-2">오류 상세</summary>
          <code className="[overflow-wrap:anywhere]">{errorCode}</code>
        </details>
      )}
    </div>
  );
}
