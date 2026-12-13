import type { ReactNode } from 'react';

export default function PublicTripsLayout({ children }: { children: ReactNode }) {
  return <div className="bg-surface">{children}</div>;
}
