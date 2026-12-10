import { Info } from 'lucide-react';
import type { ParsedNotice } from '@/lib/utils/qualityNotices';

export default function QualityNotices({ items, title }: { items: ParsedNotice[]; title?: string }) {
  if (items.length === 0) return null;

  return (
    <div className="mb-4 rounded-[10px] border border-warn-border bg-warn-bg px-3 py-2.5 text-xs">
      {title && <p className="mb-1 font-bold text-foreground">{title}</p>}
      <ul className="space-y-1">
        {items.map((item, i) => (
          <li key={`${item.text}-${i}`} className="flex items-start gap-1.5 font-semibold text-text-2">
            <Info size={12} className="mt-[2px] shrink-0 text-warn-fg" aria-hidden="true" />
            <span className="min-w-0">
              {item.text}
              {/* 할 일은 항목마다 달라 해당 항목 바로 뒤에 둔다. */}
              {item.followUp && <span className="font-medium text-muted"> · {item.followUp}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
