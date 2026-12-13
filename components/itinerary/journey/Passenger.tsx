import { MascotHead } from '@/components/common/TripMascot';
import type { Moment } from './useJourney';
import styles from './passenger.module.css';

export default function Passenger({ moment }: { moment: Moment }) {
  if (moment === 'boarding') return null;
  const happy = moment === 'laugh' || moment === 'wave';
  const startled = ['surprise', 'wind', 'bump', 'door', 'dolphin'].includes(moment);
  const face = happy ? 'happy' : startled ? 'surprised' : moment === 'nap' ? 'sleep' : 'smile';
  return (
    <g transform="translate(37 -47) scale(-.47 .47)" fill="var(--print-paper)"
      stroke="var(--print-ink)" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M47 100q2-22 38-24 31-1 36 24Z" fill="var(--print-sky)" />
      <g className={styles.head} data-face={face}>
        <MascotHead right face={face} capClass={moment === 'wind' ? styles.cap : undefined} />
      </g>
      {moment === 'camera' || moment === 'map' ? (
        <Holding item={moment} />
      ) : (
        <>
          <path d="M96 101c0-12 19-13 20 0 1 10-20 10-20 0Z" />
          {moment === 'wave' || moment === 'wind' ? (
            <g className={moment === 'wave' ? styles.wave : styles.hold}>
              <path d="M60 90Q42 90 39 70L25 72q1 32 32 33c11 0 13-15 3-15Z" />
              <path d="M24 77C18 73 16 65 17 57c1-6 6-6 8-2l1-4c2-5 8-5 9 1 4-4 9-1 8 5l-1 5c8-5 11 2 5 10-6 8-16 10-23 5Z" />
            </g>
          ) : <path d="M43 101c0-12 19-13 20 0 1 10-20 10-20 0Z" />}
        </>
      )}
    </g>
  );
}

function Holding({ item }: { item: 'map' | 'camera' }) {
  return (
    <g className={item === 'camera' ? styles.camera : styles.read}>
      <path d="M32 81c0 15 10 22 22 21 10-1 8-12 2-14l-8-9Zm85 0c1 10-1 20-10 21-8 1-11-7-7-15l3-8Z" />
      {item === 'map' ? (
        <g className={styles.map}>
          <path d="m39 65 24 6 23-7 23 6-2 31-22-6-23 7-23-6Z" />
          <path d="m63 71-1 31m24-38-1 31M45 86q12-13 25-2t27 0" strokeDasharray="4 4" fill="none" strokeWidth="2" />
          <circle cx="94" cy="82" r="5" fill="var(--logo-dot)" strokeWidth="2" />
        </g>
      ) : (
        <>
          <rect x="41" y="53" width="66" height="40" rx="8" fill="var(--print-navy)" />
          <circle cx="74" cy="73" r="15" />
          <circle cx="74" cy="73" r="9" fill="var(--print-sky)" />
          <path className={styles.flash} d="M41 43l-6-16m-5 25L14 44m37-1 6-15" strokeWidth="6" stroke="var(--journey-sun)" />
        </>
      )}
      <path d="M49 82c0-12-18-12-18 0s18 13 18 0Zm51 0c0-12 18-12 18 0s-18 13-18 0Z" />
    </g>
  );
}
