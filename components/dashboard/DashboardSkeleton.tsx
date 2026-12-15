import DashboardHeader from './DashboardHeader';
import styles from './itineraryList.module.css';

export default function DashboardSkeleton() {
  return (
    <div className={styles.root} data-trip-loading="" aria-busy="true" aria-label="내 여행을 불러오는 중">
      <DashboardHeader loading search={<div className={`${styles.search} invisible`} />}>
        <div className={styles.headingGroup}><span className={styles.heading}>내 여행</span></div>
        <span role="status" className={styles.loadingText}>불러오는 중…</span>
        <div className={`${styles.filters} h-11`} />
      </DashboardHeader>
      <div className={styles.sectionHeading} aria-hidden />
      <div className={styles.rail} aria-hidden>
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className={styles.trip}>
            <div className={styles.cover} />
            <div className="mt-3 h-4 w-3/4 rounded bg-skeleton" />
            <div className="mt-2 h-3 w-1/2 rounded bg-skeleton" />
          </div>
        ))}
      </div>
    </div>
  );
}
