import type { FactLabel } from '@/lib/itinerary/factLabels';

const TONE_CLASS: Record<FactLabel['tone'], string> = {
  confirmed: 'text-text-2',
  estimated: 'text-muted-2',
  unknown: 'text-warn-fg',
};

/** 장소 사실·비용 한 줄. 확인값·추정값·챙길 것을 색으로만이 아니라 문구로도 구분한다. */
export default function FactChip({ label, icon }: { label: FactLabel; icon?: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 tabular-nums ${TONE_CLASS[label.tone]}`} title={label.hint}>
      {icon}
      {label.text}
    </span>
  );
}
