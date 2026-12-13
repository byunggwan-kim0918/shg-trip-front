'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { X, Plus } from 'lucide-react';
import Portal from '@/components/common/Portal';
import { useModalA11y } from '@/lib/hooks/useModalA11y';

interface Props {
  open: boolean;
  initialTitle: string;
  initialTags: string[];
  initialBudget: number | null;
  busy?: boolean;
  error?: string | null;
  onSave: (payload: { title: string; tags: string[]; totalBudget?: number }) => void;
  onCancel: () => void;
  /** Safari는 클릭한 버튼에 포커스를 주지 않아 닫은 뒤 돌아갈 곳을 따로 받는다. */
  returnFocusRef?: RefObject<HTMLElement | null>;
}

const MAX_TAGS = 8;
const MAX_TAG_LEN = 12;

export default function EditItineraryModal({
  open,
  initialTitle,
  initialTags,
  initialBudget,
  busy = false,
  error,
  returnFocusRef,
  onSave,
  onCancel,
}: Props) {
  const [title, setTitle] = useState(initialTitle);
  const [tags, setTags] = useState<string[]>(initialTags);
  const [budget, setBudget] = useState(initialBudget?.toString() ?? '');
  const [tagInput, setTagInput] = useState('');
  const titleRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalA11y(open, dialogRef, returnFocusRef);

  // 열 때마다 key로 새로 마운트되므로 초기값은 useState가 맡는다. 태그가 없으면 부모가 매 렌더 새 []를
  // 넘겨, 여기서 되돌리면 폴링 리렌더마다 입력 중인 제목·태그가 지워진다.
  useEffect(() => {
    if (open) titleRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !busy) onCancel();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, busy, onCancel]);

  if (!open) return null;

  const addTag = () => {
    const v = tagInput.trim().slice(0, MAX_TAG_LEN);
    if (!v || tags.includes(v) || tags.length >= MAX_TAGS) { setTagInput(''); return; }
    setTags([...tags, v]);
    setTagInput('');
  };

  const removeTag = (t: string) => setTags(tags.filter((x) => x !== t));

  const changedBudget = budget !== (initialBudget?.toString() ?? '');
  const validBudget = !changedBudget || (/^[0-9]+$/.test(budget) && Number(budget) > 0 && Number(budget) <= 100_000_000);
  const canSave = title.trim().length > 0 && validBudget && !busy;

  return (
    <Portal>
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
        onClick={() => { if (!busy) onCancel(); }}
      >
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label="일정 편집"
          className="w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[10px] border border-card-border bg-card-bg p-5 shadow-xl"
          onClick={(e) => e.stopPropagation()}
        >
          <h2 className="text-[17px] font-bold text-foreground">일정 편집</h2>

          <div className="mt-4">
            <label className="mb-1.5 block text-xs font-bold text-muted-2">제목</label>
            <input
              ref={titleRef}
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={100}
              aria-label="여행 제목" placeholder="여행 제목"
              className="w-full rounded-[10px] border border-card-border bg-surface-3 px-3.5 py-2.5 text-base text-foreground outline-none focus:border-accent sm:text-sm"
            />
          </div>

          <div className="mt-4">
            <label className="mb-1.5 block text-xs font-bold text-muted-2">태그 <span className="font-semibold text-muted-2/70">(최대 {MAX_TAGS}개)</span></label>
            <div className="flex gap-2">
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (e.key === 'Enter') { e.preventDefault(); addTag(); }
                }}
                maxLength={MAX_TAG_LEN}
                placeholder="태그 입력 후 Enter"
                className="min-w-0 flex-1 rounded-[10px] border border-card-border bg-surface-3 px-3.5 py-2.5 text-base text-foreground outline-none focus:border-accent sm:text-sm"
              />
              <button
                type="button"
                onClick={addTag}
                disabled={!tagInput.trim() || tags.length >= MAX_TAGS}
                className="shrink-0 rounded-[10px] bg-accent px-3.5 text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
                aria-label="태그 추가"
              >
                <Plus size={16} aria-hidden="true" />
              </button>
            </div>
            {tags.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {tags.map((t) => (
                  <span key={t} className="inline-flex items-center gap-1 rounded-full bg-surface-3 px-2.5 py-1 text-xs font-semibold text-muted">
                    {t}
                    <button type="button" onClick={() => removeTag(t)} aria-label={`${t} 삭제`} className="-my-1 -mr-2 grid size-7 place-items-center opacity-70 hover:opacity-100">
                      <X size={12} aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <label className="mt-4 block text-xs font-bold text-muted-2">
            일행 전체 예산 (원)
            <input type="text" inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value)}
              aria-invalid={!validBudget}
              className="mt-1.5 w-full rounded-[10px] border border-card-border bg-surface-3 px-3.5 py-2.5 text-base text-foreground" />
          </label>
          {!validBudget && <p className="mt-1 text-xs text-danger">1원부터 1억 원까지 입력해 주세요.</p>}
          {error && <p className="mt-3 text-xs font-semibold text-danger">{error}</p>}

          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              className="min-h-[44px] rounded-[10px] px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-surface-hover disabled:opacity-50"
            >
              취소
            </button>
            <button
              type="button"
              onClick={() => onSave({ title: title.trim(), tags, ...(changedBudget && { totalBudget: Number(budget) }) })}
              disabled={!canSave}
              className="min-h-[44px] rounded-[10px] bg-accent px-4 py-2 text-sm font-bold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-50"
            >
              {busy ? '저장 중...' : '저장'}
            </button>
          </div>
        </div>
      </div>
    </Portal>
  );
}
