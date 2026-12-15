'use client';

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Trash2 } from 'lucide-react';
import type { ItineraryStep } from '@/lib/types/itinerary';
import StepCard from './StepCard';

interface Props {
  step: ItineraryStep;
  compact?: boolean;
  changed?: boolean;
  /** 확인은 상위가 ConfirmModal로 한다. */
  onRequestDelete: () => void;
  /** 재정렬/삭제 in-flight이면 핸들·삭제를 막는다. */
  disabled?: boolean;
  /** day에 스텝이 1개뿐이면 false(백엔드 규칙과 같다). */
  deletable?: boolean;
  /** 옮겨 갈 수 있는 다른 날. 비었거나 숙소·공항·역이면 옮기기를 보이지 않는다. */
  moveDays?: number[];
  onMove?: (toDay: number) => void;
}

/** 드래그 중 시각 혼란을 줄이려고 번호노드/커넥터 없는 단순 리스트로 그린다. */
export default function SortableStepCard({
  step, compact = false, changed, onRequestDelete, disabled = false, deletable = true, moveDays = [], onMove,
}: Props) {
  const locked = !!step.reservation;
  const deleteLabel = locked ? '고정 예약은 삭제할 수 없어요'
    : deletable ? '장소 삭제' : '하루에 한 곳은 남겨 두세요';
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: step.id,
    disabled: disabled || locked,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
    zIndex: isDragging ? 10 : undefined,
  };

  return (
    <div ref={setNodeRef} style={style} className="mb-2.5 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-1.5 @min-[35rem]:flex">
      <button
        type="button"
        className="flex h-11 w-9 shrink-0 cursor-grab pointer-coarse:w-11 touch-none items-center justify-center rounded-lg text-muted-2 transition-colors hover:bg-surface-hover hover:text-foreground active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40"
        aria-label="드래그로 순서 변경"
        disabled={disabled || locked}
        {...attributes}
        {...listeners}
      >
        <GripVertical size={18} aria-hidden="true" />
      </button>

      <div className="col-span-2 min-w-0 flex-1">
        <StepCard
          step={step} compact={compact} isSelected={changed}
          isExpanded={false}
          onToggleExpand={() => {}}
          onClick={() => {}}
          editMode
        />
      </div>

      {onMove && !locked && !step.fixed && moveDays.length > 0 && (
        <select
          value=""
          disabled={disabled}
          onChange={(e) => {
            const day = Number(e.target.value);
            if (day) onMove(day);
          }}
          className="col-start-2 ml-2 h-10 pointer-coarse:h-11 shrink-0 justify-self-start rounded-lg border border-card-border bg-card-bg px-1.5 text-xs font-semibold text-text-2 transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="다른 날로 옮기기"
          title="다른 날로 옮기기"
        >
          <option value="">날 옮기기</option>
          {moveDays.map((d) => (
            <option key={d} value={d}>{d}일차로</option>
          ))}
        </select>
      )}

      <button
        type="button"
        onClick={onRequestDelete}
        disabled={disabled || !deletable || locked}
        className="col-start-3 flex h-10 w-10 pointer-coarse:size-11 shrink-0 items-center justify-center rounded-lg text-muted-2 transition-colors hover:bg-danger/10 hover:text-danger disabled:cursor-not-allowed disabled:opacity-30"
        aria-label={deleteLabel}
        title={deleteLabel}
      >
        <Trash2 size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
