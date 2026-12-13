import Link from 'next/link';
import Logo from '@/components/common/Logo';
import ThemeToggle from '@/components/common/ThemeToggle';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh items-center justify-center bg-surface px-[22px] pt-24 pb-[min(15svh,140px)] max-[480px]:pb-[min(21svh,175px)]">
      <header className="absolute inset-x-[clamp(16px,3vw,36px)] top-[clamp(16px,3vw,32px)] flex items-center justify-between">
        <Link href="/" aria-label="SHG trip 홈으로 이동" className="grid size-11 place-items-center rounded-xl">
          <Logo size={36} />
        </Link>
        <ThemeToggle />
      </header>
      <main className="w-full max-w-[356px] [&_h1]:text-center [&_h1]:text-[clamp(25px,4vw,30px)] [&_h1]:leading-[1.35] [&_h1]:font-[680] [&_h1]:tracking-[-0.018em]">
        {children}
      </main>
    </div>
  );
}
