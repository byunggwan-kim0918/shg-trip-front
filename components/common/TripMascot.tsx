import styles from './TripMascot.module.css';

export function MascotHead({ right, face = 'smile', capClass }: {
  right: boolean;
  face?: 'smile' | 'happy' | 'sleep' | 'surprised';
  capClass?: string;
}) {
  return (
    <g className={styles.head}>
      <path d="M49 50C46 31 68 19 89 20c27 0 44 15 41 39-2 23-22 33-48 31-24-1-40-14-33-40z" />
      {face === 'happy' || face === 'sleep' ? (
        <g strokeWidth="3.4" fill="none">
          <path d={face === 'happy' ? 'M58 62q5-10 11-1m15-1q5-10 11-1' : 'M58 61q6 6 11-1m15-1q5 6 11-1'} />
          {face === 'happy' ? <>
            <path d="M69 68q9 2 19-1c-2 15-15 15-19 1Z" fill="var(--print-ink)" />
            <path d="M55 68h6m35-2h7" stroke="var(--journey-cheek)" opacity=".58" strokeWidth="4" />
          </> : <ellipse cx="77" cy="72" rx="3" ry="3.6" />}
        </g>
      ) : (
        <g className={styles.face}>
          <g className={styles.eyes} fill="var(--print-ink)" stroke="none">
            <ellipse cx="64" cy="61" rx="3.4" ry="5" />
            <ellipse cx="90" cy="59" rx="3.4" ry="5" />
          </g>
          {face === 'surprised' ? <ellipse cx="78" cy="72" rx="5" ry="5.5" fill="var(--print-ink)" />
            : <path className={styles.smile} d="M72 70q6 8 12-1" fill="none" strokeWidth="3" />}
        </g>
      )}
      <g className={capClass}>
        <g fill="var(--print-navy)">
          <ellipse cx="91" cy="13" rx="6" ry="4" />
          <path d="M54 38C59 6 119 3 130 37q3 8 1 16c-17-8-42-12-66-9z" />
          <path className={styles.brim} d="M100 45C77 32 35 37 31 45c-5 9 33 4 44 2z" />
        </g>
        <g transform={right ? 'translate(181 0) scale(-1 1)' : undefined}>
          <path d="M84 33c5 0 4-10 13-10" stroke="var(--print-paper)" fill="none" strokeWidth="3" />
          <circle cx="97" cy="23" r="3.7" fill="var(--logo-dot)" stroke="none" />
        </g>
      </g>
    </g>
  );
}

export function TripAvatar() {
  return (
    <svg className={styles.avatar} viewBox="24 0 116 98" aria-hidden="true"
      fill="var(--print-paper)" stroke="var(--print-ink)"
      strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round">
      <g transform="translate(164 0) scale(-1 1)">
        <MascotHead right />
      </g>
    </svg>
  );
}

export default function TripMascot({ facing = 'left' }: { facing?: 'left' | 'right' }) {
  return (
    <svg className={styles.companion} viewBox="0 0 164 156"
      aria-hidden="true" fill="var(--print-paper)" stroke="var(--print-ink)"
      strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
      <Traveler facing={facing} />
    </svg>
  );
}

export function Traveler({ facing = 'left', boarding = false }: { facing?: 'left' | 'right'; boarding?: boolean }) {
  return (
    <g className={boarding ? styles.boarding : undefined} transform={facing === 'right' ? 'translate(164 0) scale(-1 1)' : undefined}>
      <ellipse cx="96" cy="146" rx="46" ry="3" stroke="none" fill="var(--foreground)" opacity=".12" />
      <g className={styles.traveler}>
        <g fill="var(--print-sky)">
          <path d="M119 79c1-19 18-18 20-4" fill="none" />
          <path d="M113 76c14-8 29-6 33 5l8 29q3 15-12 18l-26 3z" />
          <path d="M133 93l13-3q7-1 9 6l3 13q1 7-5 9l-16 3z" />
          <path d="M135 101l18-4" fill="none" strokeWidth="2.5" />
        </g>
        {boarding ? (
          <g className={styles.feet} fill="var(--print-navy)">
            <path d="M75 121v7l-10 3c-9 3-9 13 0 13h20c5 0 6-3 6-8v-15Z" />
            <path d="M103 121v15c0 5 2 8 6 8h20c10 0 8-11-1-13l-9-3v-7Z" />
          </g>
        ) : (
          <g fill="var(--print-navy)">
            <path d="M76 119q-3 7-14 9c-13 3-11 15-2 16h22q6 0 6-8v-12z" />
            <path d="M104 127l13 13q7 8 14-1l10-13c6-9-5-16-14-8l-9 4z" />
          </g>
        )}
        <path d="M74 76c-4 13-14 28-9 42 6 18 60 19 65 1 4-14-8-37-19-44z" />
        {!boarding && <g className={styles.arm}>
          <path d="M74 91c-10 5-20 5-30-1l-7 13c13 10 28 11 39 6" />
          <g className={styles.hand}>
            <path d="M46 95c-6-5-11-8-16-8-4 0-5 4-1 7l4 3c-9 1-15-3-21-6-5-2-8 3-4 8 7 8 18 13 28 11 6-1 12-5 10-15z" />
            <path d="M9 100q5 0 12 4" fill="none" strokeWidth="2.6" />
          </g>
        </g>}
        <path d="M103 83q14 13 13 44l9-4q3-24-13-43z" fill="var(--print-sky)" />
        <path d="M125 95c14 11 5 25-9 22-13-3-10-17-1-16l4 1" />
        <MascotHead right={facing === 'right'} />
        {boarding && <WalkingArm />}
      </g>
      {!boarding && <path className={styles.marks} d="m9 75 8 5m6-14 3 9" fill="none" stroke="var(--accent)" />}
    </g>
  );
}

function WalkingArm() {
  return (
    <g className={styles.shoulder}>
      <path d="M73 90C65 89 51.5 94 51.5 102c0 10 11 10 24.5 2" />
      <g className={styles.elbow}>
        <path d="M63 108q8-5 11-14l-7-7q-10 5-14 10" />
        <circle cx="59" cy="102" r="6.45" stroke="none" />
        <path d="M62 94c-2-6 3-12 9-12 5-1 9 2 9 7 4 4 0 10-7 10-5 0-9-2-11-5Z" />
      </g>
    </g>
  );
}
