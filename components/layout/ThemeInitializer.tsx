'use client';

import { useEffect } from 'react';
import { applyInitialTheme } from '@/lib/themeBoot';
import { useAppStore } from '@/lib/stores';

/** 루트 레이아웃에 한 번만 마운트한다. */
export default function ThemeInitializer() {
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');

    const syncTheme = () => {
      applyInitialTheme();
      const theme = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
      useAppStore.setState({ theme });
    };

    syncTheme();
    mq.addEventListener('change', syncTheme);
    return () => mq.removeEventListener('change', syncTheme);
  }, []);

  return null;
}
