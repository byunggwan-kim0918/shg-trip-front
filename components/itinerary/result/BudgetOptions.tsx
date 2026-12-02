import type { BudgetAssessment, BudgetComparison, BudgetCosts } from '@/lib/types/itinerary';
import { formatBudget } from '@/lib/utils/format';

function won(amount: number) {
  return `${formatBudget(amount)}원`;
}

function total(costs: BudgetCosts) {
  return costs.confirmed + costs.estimated;
}

function assessmentText(assessment: BudgetAssessment | null | undefined, costs: BudgetCosts, budget: number) {
  switch (assessment) {
    case 'CONFIRMED_OVER': return `확인된 비용만 ${won(costs.confirmed - budget)} 초과`;
    case 'ESTIMATED_OVER': return `추정 포함 합계 ${won(total(costs) - budget)} 초과`;
    case 'UNKNOWN_REMAINS': return '미확인 비용이 있어 예산 충족 여부를 확인할 수 없습니다.';
    case 'ESTIMATED_WITHIN': return '추정 합계는 예산 범위 안입니다.';
    case 'CONFIRMED_WITHIN': return '확인된 합계는 예산 범위 안입니다.';
    default: return total(costs) > budget ? `합계 기준 ${won(total(costs) - budget)} 초과` : null;
  }
}

function CostBreakdown({ costs }: { costs: BudgetCosts }) {
  return (
    <>
      <p>숙소 {won(costs.lodging)} · 식사 {won(costs.meals)} · 방문 {won(costs.visits)} · 교통 {won(costs.transport)}</p>
      <p>확인 {won(costs.confirmed)} · 추정 {won(costs.estimated)} · 미확인 {costs.unknown}건</p>
    </>
  );
}

export default function BudgetOptions({ comparison, budget, onEdit, onBudgetEdit }: {
  comparison: BudgetComparison;
  budget: number;
  onEdit?: (day: number) => void;
  onBudgetEdit?: () => void;
}) {
  const { current, option, policy, assessment, optionAssessment } = comparison;
  const firstRemoval = option?.removed[0];
  const currentTotal = total(current);
  const excess = currentTotal - budget;
  const budgetLabel = policy === 'CAP' ? '예산 상한' : policy === 'TARGET' ? '목표 예산' : '예산';
  return (
    <details className="mt-2 text-xs leading-relaxed text-muted-2">
      <summary className="w-fit cursor-pointer font-semibold">{excess > 0 ? '비용 내역과 예산 조정' : '비용 내역'}</summary>
      <div className="mt-1 space-y-1">
        <p className="font-semibold text-foreground">현재 방문 유지 · {won(currentTotal)}</p>
        <p>{budgetLabel} {won(budget)}</p>
        <p>{assessmentText(assessment, current, budget)}</p>
        <CostBreakdown costs={current} />
        {current.unknown > 0 && assessment !== 'UNKNOWN_REMAINS'
          && <p>미확인 비용은 합계에서 빠져 있어 최종 지출을 확정할 수 없습니다.</p>}
        {option && excess > 0 && (
          <div className="space-y-1 border-t border-card-border pt-1">
            <p className="font-semibold text-foreground">선택 방문을 줄인 안 · {won(total(option.projected))} 예상</p>
            <p>제외 후보 {option.removed.map(({ day, name }) => `${day}일차 ${name}`).join(', ')}</p>
            <CostBreakdown costs={option.projected} />
            <p>{won(currentTotal - total(option.projected))} 절감 예상</p>
            <p>{assessmentText(optionAssessment, option.projected, budget)}</p>
            <p>편집해 저장하면 이동 경로와 비용을 다시 확인합니다.</p>
          </div>
        )}
        {excess > 0 && (
          <div className="flex flex-wrap gap-x-3">
            {firstRemoval && onEdit && (
              <button type="button" onClick={() => onEdit(firstRemoval.day)} className="font-semibold text-foreground underline">
                선택 방문 편집
              </button>
            )}
            {onBudgetEdit && <button type="button" onClick={onBudgetEdit} className="font-semibold text-foreground underline">예산 변경</button>}
          </div>
        )}
      </div>
    </details>
  );
}
