import type { ParsedNotice } from '@/lib/utils/qualityNotices';

export default function QualityNotices({ items }: { items: ParsedNotice[] }) {
  return items.map(item => (
    <div key={JSON.stringify(item)} role="region"
      aria-label={item.day == null ? '여행 전체 확인 사항' : item.day + '일차 확인 사항'}
      className="flex items-baseline gap-3 text-[13px] leading-[1.65] text-text-2">
      <span aria-hidden className="shrink-0 text-xs font-semibold text-accent">
        {item.day == null ? '전체' : item.day + '일차'}
      </span>
      <p className="min-w-0 break-keep [overflow-wrap:anywhere]">
        {item.text}{item.followUp && <span className="text-muted"> · {item.followUp}</span>}
      </p>
    </div>
  ));
}
