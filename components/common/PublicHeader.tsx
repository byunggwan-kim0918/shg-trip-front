import type { ReactNode } from 'react';
import Link from 'next/link';
import Logo from './Logo';
import styles from './publicHeader.module.css';

export default function PublicHeader({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <header className={`${styles.header} ${className}`}>
      <Link href="/" className={styles.brand} aria-label="SHG trip 홈으로 이동">
        <Logo size={32} />
        <span>SHG trip</span>
      </Link>
      {children}
    </header>
  );
}
