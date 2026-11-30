import type { CostSummary } from '@/lib/types/itinerary';
import { costSummaryLabels } from '@/lib/itinerary/factLabels';
import { formatBudget } from '@/lib/utils/format';

/**
 * 서버가 근거별로 나눠 센 여행 비용. 모르는 금액이 있으면 "최소"로 적고 예산 판단을 보류한다.
 * 화면 머리말 한 줄과 설명 한 줄만 그린다.
 */
export default function CostSummaryLine({ summary, budget }: { summary: CostSummary; budget: number | null }) {
  const labels = costSummaryLabels(summary);
  return (
    <>
      <span className={summary.overBudget ? 'font-semibold text-danger' : undefined}>
        {' · 비용 '}
        <b className="text-foreground tabular-nums">{labels.total}</b>
        {labels.perPerson && <span className="tabular-nums">{` (${labels.perPerson})`}</span>}
        {budget != null && (
          <>
            {' / 예산 '}<span className="tabular-nums">{formatBudget(budget)}원</span>
            {labels.budget && <span>{` · ${labels.budget.text}`}</span>}
          </>
        )}
      </span>
      <span className="mt-1 block text-xs font-normal text-muted-2">{labels.note}</span>
    </>
  );
}
