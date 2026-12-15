'use client';

import { Sun, Moon } from 'lucide-react';
import { useAppStore } from '@/lib/stores';
import { toggleThemeWithTransition } from '@/lib/theme';

/** 진입 화면들과 여행 목록이 같은 컴포넌트를 써야 화면마다 아이콘·크기·전환이 달라지지 않는다. */
export default function ThemeToggle({ className = '' }: { className?: string }) {
  const theme = useAppStore((s) => s.theme);
  const label = theme === 'light' ? '다크 모드로 전환' : '라이트 모드로 전환';
  return (
    <button
      type="button"
      onClick={toggleThemeWithTransition}
      className={`inline-flex size-11 shrink-0 items-center justify-center rounded-[10px] text-muted transition-colors hover:bg-surface-hover hover:text-foreground ${className}`}
      title={label}
      aria-label={label}
    >
      {theme === 'light' ? <Moon size={17} aria-hidden="true" /> : <Sun size={17} aria-hidden="true" />}
    </button>
  );
}
