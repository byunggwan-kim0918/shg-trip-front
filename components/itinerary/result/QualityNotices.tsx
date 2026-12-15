import type { ParsedNotice } from '@/lib/utils/qualityNotices';

export default function QualityNotices({ items }: { items: ParsedNotice[] }) {
  const groups = new Map<number | null, ParsedNotice[]>();
  for (const item of items) {
    const group = groups.get(item.day);
    if (group) group.push(item);
    else groups.set(item.day, [item]);
  }
  return Array.from(groups, ([day, notices]) => (
    <div key={day ?? 'trip'} role="region"
      aria-label={day == null ? '여행 전체 확인 사항' : day + '일차 확인 사항'}
      className="flex items-baseline gap-3 text-[13px] leading-[1.65] text-text-2">
      <span aria-hidden className="shrink-0 text-xs font-semibold text-accent">
        {day == null ? '전체' : day + '일차'}
      </span>
      <ul className="min-w-0 space-y-1.5 break-keep [overflow-wrap:anywhere]">
        {notices.map(item => (
          <li key={JSON.stringify(item)}>
            {item.text}{item.followUp && <span className="text-muted"> · {item.followUp}</span>}
          </li>
        ))}
      </ul>
    </div>
  ));
}
