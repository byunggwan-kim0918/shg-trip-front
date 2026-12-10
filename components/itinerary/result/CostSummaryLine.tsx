import type { CostSummary } from '@/lib/types/itinerary';
import { accessFareLabel, costSummaryLabels } from '@/lib/itinerary/factLabels';
import { formatBudget } from '@/lib/utils/format';

export default function CostSummaryLine({ summary, budget }: { summary: CostSummary; budget: number | null }) {
  const labels = costSummaryLabels(summary);
  const excess = summary.overBudget && budget != null ? Math.max(0, summary.total - budget) : 0;
  return (
    <span className={summary.overBudget ? 'font-semibold text-danger' : undefined}>
      {'비용 '}
      <b className="text-foreground tabular-nums">{labels.total}</b>
      {labels.perPerson && <span className="tabular-nums">{` (${labels.perPerson})`}</span>}
      {budget != null && (
        <>
          {' / 예산 '}<span className="tabular-nums">{formatBudget(budget)}원</span>
          {labels.budget && <span>{` · ${labels.budget.text}`}</span>}
          {excess > 0 && <span className="tabular-nums">{` ${labels.amount(excess)}`}</span>}
        </>
      )}
    </span>
  );
}

export function costSummaryDetails(summary: CostSummary): string[] {
  const details: string[] = [];
  const { note } = costSummaryLabels(summary);
  if (note) details.push(note);
  for (const { dayNumber, mode, fare } of summary.accessFares ?? []) {
    const text = accessFareLabel(mode, fare);
    if (text) details.push(`${dayNumber}일차 ${text}`);
  }
  return details;
}
