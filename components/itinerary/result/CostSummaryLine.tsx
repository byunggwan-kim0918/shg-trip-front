import type { CostSummary } from '@/lib/types/itinerary';
import { accessFareLabel, costSummaryLabels } from '@/lib/itinerary/factLabels';
import { formatBudget } from '@/lib/utils/format';

/**
 * 예산과 비교할 때 미확인 비용이 남아 있으면 부분 합계를 표시한다.
 */
export default function CostSummaryLine({ summary, budget, compact = false }: { summary: CostSummary; budget: number | null; compact?: boolean }) {
  const labels = costSummaryLabels(summary);
  const excess = summary.overBudget && budget != null ? Math.max(0, summary.total - budget) : 0;
  const noteClass = compact ? 'order-last basis-full text-xs font-normal text-muted-2' : 'mt-1 block text-xs font-normal text-muted-2';
  return (
    <>
      <span className={summary.overBudget ? 'font-semibold text-danger' : undefined}>
        {compact ? '비용 ' : ' · 비용 '}
        <b className="text-foreground tabular-nums">{labels.total}</b>
        {labels.perPerson && <span className="tabular-nums">{` (${labels.perPerson})`}</span>}
        {budget != null && (
          <>
            {' / 예산 '}<span className="tabular-nums">{formatBudget(budget)}원</span>
            {labels.budget && <span>{` · ${labels.budget.text}`}</span>}
            {excess > 0 && <span className="tabular-nums">{` ${formatBudget(excess)}원`}</span>}
          </>
        )}
      </span>
      <span className={noteClass}>{labels.note}</span>
      {summary.accessFares?.map(({ dayNumber, placeId, mode, fare }, index) => {
        const text = accessFareLabel(mode, fare);
        return text && <span key={`${dayNumber}-${placeId}-${index}`} className={noteClass}>{dayNumber}일차 {text}</span>;
      })}
    </>
  );
}
