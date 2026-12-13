'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { RETURN_TO_PARAM, sanitizeReturnTo } from '@/lib/auth/returnTo';

/** 비회원이 로그인하면 지금 보던 화면으로 돌아오고, 만든 일정·대화는 계정으로 옮겨진다. */
export function loginHrefFor(path: string | null): string {
  const returnTo = sanitizeReturnTo(path);
  return returnTo ? `/login?${new URLSearchParams({ [RETURN_TO_PARAM]: returnTo })}` : '/login';
}

export default function GuestLoginLink({ className, label = '로그인' }: { className?: string; label?: ReactNode }) {
  const pathname = usePathname();
  return (
    <Link href={loginHrefFor(pathname)} className={className}>
      {label}
    </Link>
  );
}
