import { photoFiles, thumbnail } from './chatPhotos.mjs';
import Image from 'next/image';
import { settlePhoto } from './photoMotion';
import TripMascot from '@/components/common/TripMascot';
import styles from './tripChat.module.css';

export default function DepartureScene() {
  return (
    <div className={styles.scene} aria-hidden="true">
      <svg viewBox="0 0 560 120" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {/* 해안선을 따라 달리는 기차 */}
        <g className={styles.landscape}>
          <path d="M8 85q36-1 62-20c30-23 40 14 76 5 27-7 36 2 53 14m-87-15q35-10 57-26c9-6 14 6 24 6 13 0 16 12 33 16" />
          <path d="M56 38c-5 0-4-7 2-7 1-10 15-11 18-2 10-2 14 9 6 9H56Zm150-19 5 3 6-4m3 11 4 3 5-4" />
          <path d="M49 90h169M69 95h128M103 96v13m64-13v11M72 96v6m127-6v5" />
          <g fill="var(--surface)">
            <path d="M86 86V70q0-5 6-5h40v21Zm46-21h39c11 0 23 12 23 17q0 4-7 4h-55Z" />
            <path d="M86 81h106m-2-5h-14l-5-6h12m-82-5 5-6h10l4 6" />
          </g>
          <path d="M93 73h4m6 0h4m7 0h4m6 0h1m14 0h4m7 0h4m6 0h4" strokeWidth="4" />
          <path d="M35 90V72m-6 9 6-10 6 10m-14 6 8-12 8 12M60 90V65m-6 9 6-11 6 11m-15 7 9-14 9 14m-18 5 9-13 9 13" />
          {/* 수평선과 등대 */}
          <path d="M342 99c14-8 30-4 44-17q11-11 23-6l21 10 28-4c16-2 21 10 44 11m-89 1h125m-179 9h56m10 1h19m32 2h31m-75 6h40" />
          <circle cx="486" cy="57" r="13" fill="var(--logo-dot)" stroke="none" />
          <path d="M500 69h28l-10-17q-2-3-3 1l-2 12m0 5 1 3h-11l-3-3m-5 7h34m-170 5 14-11 12 5m42 5 4-26h12l4 26" />
          <path d="M429 53h16v-3h-16Zm3-3v-8h10v8m-13-8 8-6 8 6zm8-7v-3" fill="var(--surface)" />
          <path d="M431 62h13l1 7h-15Z" fill="currentColor" />
          <path d="M526 36c-6-1-3-7 1-7 1-9 13-8 14-2 7-2 11 9 4 9Z" />
        </g>
      </svg>
      <span className={styles.keepsake} ref={(node) => settlePhoto('street', node)}>
        <Image src={thumbnail(photoFiles.keepsake)} alt="" width={128} height={160} unoptimized loading="eager" />
      </span>
      <TripMascot facing="right" />
    </div>
  );
}
