import styles from './itineraryList.module.css';

export default function DashboardSkeleton() {
  return (
    <div className={styles.root} data-trip-loading="" aria-busy="true" aria-label="내 여행을 불러오는 중">
      <div className={styles.toolbar}>
        <span className={styles.heading}>내 여행</span>
        <span role="status" className="flex h-11 items-center text-sm text-muted">불러오는 중…</span>
        <div className={`${styles.filters} h-11`} />
        <div className={`${styles.search} invisible`} />
      </div>
      <div className={styles.spread} aria-hidden>
        <div className={styles.feature}>
          <div className={styles.print}>
            <div className={styles.cover} />
            <div className="h-10" />
          </div>
          <div className={`${styles.copy} min-h-48 space-y-3`}>
            <div className="h-3 w-24 rounded bg-skeleton" />
            <div className="h-5 w-3/4 rounded bg-skeleton" />
            <div className="h-3 w-1/3 rounded bg-skeleton" />
          </div>
        </div>
        <div>
          <div className={`${styles.sectionHeading} h-7`} />
          <div className={styles.list}>
            {[0, 1, 2].map(i => (
              <div key={i} className={styles.row}>
                <div className={styles.cover} />
                <div className="space-y-3">
                  <div className="h-4 w-3/4 rounded bg-skeleton" />
                  <div className="h-3 w-1/2 rounded bg-skeleton" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
