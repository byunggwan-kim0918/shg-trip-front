'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { Compass } from 'lucide-react';
import PublicHeader from '@/components/common/PublicHeader';
import ThemeToggle from '@/components/common/ThemeToggle';
import { useAuthStore } from '@/lib/stores';
import AvatarMenu from './AvatarMenu';

export default function Header({ children }: { children: ReactNode }) {
  const guest = useAuthStore(s => s.user?.guest === true);

  return (
    <PublicHeader className="shrink-0">
      <nav aria-label="여행 메뉴" className="flex shrink-0 items-center gap-1 sm:gap-3">
        <Link href="/trips" title="여행 코스" className="inline-flex min-h-11 min-w-11 items-center justify-center text-sm font-medium hover:text-accent sm:px-3">
          <Compass size={19} aria-hidden className="sm:hidden" />
          <span className="max-sm:sr-only">여행 코스</span>
        </Link>
        {children}
        <ThemeToggle />
        {!guest && <AvatarMenu header />}
      </nav>
    </PublicHeader>
  );
}
