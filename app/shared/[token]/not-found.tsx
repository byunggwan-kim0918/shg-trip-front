import Link from 'next/link';
import { LinkIcon } from 'lucide-react';
import EmptyState from '@/components/common/EmptyState';

export default function SharedNotFound() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm">
        <EmptyState
          icon={LinkIcon}
          title="링크가 만료됐거나 잘못됐어요"
          description="여행을 공유한 분에게 새 링크를 요청해 주세요."
        />
        <div className="mt-2 text-center">
          <Link href="/" className="inline-flex min-h-11 items-center px-3 text-[13px] font-semibold text-accent-weak-fg hover:underline">
            SHG trip 홈으로
          </Link>
        </div>
      </div>
    </div>
  );
}
