import type { ReactNode } from 'react';
import Link from 'next/link';
import Logo from './Logo';
import styles from './publicHeader.module.css';

export default function PublicHeader({ children, className = '', width }: { children: ReactNode; className?: string; width?: 'article' | 'list' }) {
  return (
    <header className={`${styles.header} ${width ? styles[width] : ''} ${className}`}>
      <Link href="/" className={styles.brand} aria-label="SHG trip 홈으로 이동">
        <Logo size={32} />
        <span>SHG trip</span>
      </Link>
      {children}
    </header>
  );
}
