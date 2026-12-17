import Link from 'next/link';
import SiteHeader from '@/components/common/PublicHeader';
import ThemeToggle from '@/components/common/ThemeToggle';
import AuthNavLink from './AuthNavLink';

export default function PublicHeader({ detail = false }: { detail?: boolean }) {
  return (
    <SiteHeader className="sticky top-0 z-50 bg-surface" width={detail ? 'article' : 'list'}>
      <nav aria-label="여행 메뉴" className="flex items-center gap-3 text-sm font-medium sm:gap-6">
        <Link href="/trips" className="inline-flex min-h-11 items-center hover:text-accent">
          여행 코스
        </Link>
        <AuthNavLink />
        <ThemeToggle />
      </nav>
    </SiteHeader>
  );
}

export function PublicFooter() {
  return (
    <footer className="mt-16 border-t border-divider py-8 text-center">
      <nav className="mb-2 flex justify-center gap-4 text-xs text-text-2">
        <Link href="/trips" className="inline-flex min-h-[44px] items-center transition-colors hover:text-foreground">여행 코스</Link>
        <Link href="/terms" className="inline-flex min-h-[44px] items-center transition-colors hover:text-foreground">이용약관</Link>
        <Link href="/privacy" className="inline-flex min-h-[44px] items-center transition-colors hover:text-foreground">개인정보처리방침</Link>
      </nav>
      <p className="text-xs text-muted-2">&copy; 2026 SHG trip</p>
    </footer>
  );
}
