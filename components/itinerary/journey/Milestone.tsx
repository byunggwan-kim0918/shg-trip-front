import type { Vehicle } from './useJourney';
import styles from './milestone.module.css';

const paper = 'var(--print-paper)';
const blue = 'var(--print-navy)';
const steel = 'var(--journey-shade)';

function RoadSign() {
  return (
    <>
      <rect x="2" y="9" width="156" height="74" rx="6" fill="var(--journey-sign)" />
      <rect x="6" y="13" width="148" height="66" rx="4" stroke={paper} strokeWidth="2" fill="none" />
      <path d="M118 61V48l18-18m-13 0h13v13" stroke={paper} strokeWidth="5" fill="none" />
    </>
  );
}

function Station() {
  return (
    <>
      <rect x="2" y="4" width="156" height="82" rx="3" fill={paper} stroke={steel} strokeWidth="2" />
      <path d="M2 63H158V79H2Z" fill={blue} />
      <path d="M20 71H140m-6-4 6 4-6 4" fill="none" stroke={paper} strokeWidth="2" />
      <circle cx="80" cy="71" r="6" fill={paper} />
      <circle cx="80" cy="71" r="3.5" fill={blue} />
    </>
  );
}

function Cloud() {
  return (
    <>
      <path d="M1 68q3-11 18-14 0-17 20-21Q43 7 73 7q26-3 36 19 21-6 28 16 16 2 17 20l6 5q-19 7-47 8l-31 6-47-3Z" fill="var(--journey-tint)" />
      <path d="M3 67q11-13 23-10c-6-16 7-22 17-21Q53 5 82 11q17 1 26 19 21-4 23 16 15-1 19 15l10 6-28 4-66 2Z" fill={paper} />
      <path d="m19 83 61 3-43 1Zm60-4 65-3-19 5Z" fill={paper} opacity=".8" />
    </>
  );
}

function Buoy() {
  return (
    <>
      <path d="M72 22V10h16v12M61 20h38" stroke={blue} strokeWidth="4" fill="var(--journey-sun)" />
      <rect x="15" y="22" width="130" height="66" rx="6" fill={blue} stroke={paper} strokeWidth="3" />
    </>
  );
}

const signs = { car: RoadSign, bus: RoadSign, train: Station, plane: Cloud, ship: Buoy };

export default function Milestone({ vehicle, value }: { vehicle: Vehicle; value: number }) {
  const Sign = signs[vehicle];
  const road = vehicle === 'car' || vehicle === 'bus';
  return (
    <div className={styles.marker} data-milestone={value}>
      <div className={styles.sign}>
        {vehicle !== 'plane' && <div className={styles.pole} />}
        <svg className={styles.board} viewBox="0 0 160 92" strokeLinejoin="round" strokeLinecap="round">
          <Sign />
          <text x={road ? 60 : 80} y={{ train: 48, plane: 61, ship: 69, bus: 60, car: 60 }[vehicle]}
            fill={road || vehicle === 'ship' ? paper : blue} textAnchor="middle">
            {value}<tspan fontSize="31" dx="2">%</tspan>
          </text>
        </svg>
        {vehicle === 'ship' && (
          <svg className={styles.float} viewBox="0 0 120 46">
            <path d="M32 28 49 0h22l17 28" fill="var(--journey-tint)" />
            <path d="M17 24h86l-8 14H25Z" fill={blue} stroke={paper} strokeWidth="2" />
            <path d="M1 39h39m13 4h43m-10-6h34" stroke={paper} strokeWidth="3" />
          </svg>
        )}
      </div>
    </div>
  );
}
