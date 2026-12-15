import PublicHeader from '@/components/common/PublicHeader';
import ThemeToggle from '@/components/common/ThemeToggle';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh items-center justify-center bg-surface px-[22px] pt-24 pb-[min(15svh,140px)] max-[480px]:pb-[min(21svh,175px)]">
      <PublicHeader className="absolute inset-x-0 top-0">
        <ThemeToggle />
      </PublicHeader>
      <main className="w-full max-w-[356px] [&_h1]:text-center [&_h1]:text-[clamp(25px,4vw,30px)] [&_h1]:leading-[1.35] [&_h1]:font-[680] [&_h1]:tracking-[-0.018em]">
        {children}
      </main>
    </div>
  );
}
