import { BusFront, CarFront, Plane, Ship, TrainFront } from 'lucide-react';
import { Traveler } from '@/components/common/TripMascot';
import type { Vehicle } from './useJourney';
import styles from './boarding.module.css';

const transport = {
  train: { label: '기차', icon: TrainFront },
  car: { label: '자동차', icon: CarFront },
  bus: { label: '버스', icon: BusFront },
  plane: { label: '비행기', icon: Plane },
  ship: { label: '배', icon: Ship },
};

function Wayfinding({ left, right }: { left: Vehicle; right: Vehicle }) {
  const Left = transport[left].icon;
  const Right = transport[right].icon;
  return (
    <g className={styles.station} data-left={left} data-right={right}>
      <path d="M-1800 226H1800V300H-1800Z" fill="var(--journey-shade)" />
      <path d="M-1800 226H1800" stroke="var(--journey-tint)" strokeWidth="3" />
      <path d="M-1800 270H1800M-1800 236H1800" stroke="var(--journey-glass)" opacity=".32" />
      <path d="M-1800 278H1800" stroke="var(--journey-tint)" strokeDasharray="32 2" strokeWidth="6" />
      {[-120, 120].map(x => (
        <g key={x} transform={'translate(' + x + ' 0)'}>
          <path d="M0 95V240" stroke="var(--journey-glass)" strokeWidth="8" />
          <path d="M-1.5 100V240" stroke="var(--journey-shade)" strokeWidth="3" />
          <rect x="-8" y="231" width="16" height="10" rx="1" fill="var(--journey-glass)" />
        </g>
      ))}
      <rect x="-142" y="53" width="284" height="51" rx="3" fill="var(--print-ink)" />
      <rect x="-142" y="51" width="284" height="49" rx="3" fill="var(--print-navy)" />
      <path d="M-141 52H141" stroke="var(--journey-shade)" strokeWidth="2" />
      <g fill="none" stroke="var(--print-paper)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M-106 76h-21m9-9-9 9 9 9M106 76h21m-9-9 9 9-9 9" />
        <Left x="-97" y="63" size={26} strokeWidth={1.9} stroke="var(--print-paper)" />
        <Right x="71" y="63" size={26} strokeWidth={1.9} stroke="var(--print-paper)" />
      </g>
      <g fill="var(--print-paper)" fontSize="19" fontWeight="560">
        <text x="-63" y="83">{transport[left].label}</text>
        <text x="63" y="83" textAnchor="end">{transport[right].label}</text>
      </g>
    </g>
  );
}

// 창가의 승객과 승차 전 캐릭터는 같은 시점에 보이지 않는다.
export default function Boarding({ vehicle, alternative }: { vehicle: Vehicle; alternative: Vehicle }) {
  const door = { train: 451, car: 469, bus: 609, plane: 564, ship: 424 }[vehicle];
  const fromLeft = door > 500;
  const start = door + (fromLeft ? -83 : 83);
  return (
    <g>
      {vehicle === 'train' && <g className={styles.platform}>
        <path d="M-1000 230H2000V300H-1000Z" fill="var(--journey-shade)" />
        <path d="M-1000 230H2000" stroke="var(--journey-tint)" strokeWidth="4" />
        <path d="M-1000 239H2000" stroke="var(--journey-light)" strokeWidth="6" strokeDasharray="28 2" />
        <path d="M-1000 282H2000" stroke="var(--journey-glass)" strokeWidth="36" />
        <path d="M-1000 267H2000" stroke="var(--journey-tint)" strokeWidth="3" />
      </g>}
      {vehicle === 'plane' && <g className={styles.platform}>
        <path d="M-1000 251H2000V300H-1000Z" fill="var(--journey-asphalt)" />
        <path d="M-1000 251H2000M-1000 291H2000" stroke="var(--journey-tint)" strokeWidth="3" />
        <path d="M0 270h1000" stroke="var(--journey-sun)" strokeWidth="4" strokeDasharray="34 14" />
      </g>}
      {vehicle === 'ship' && <g className={styles.platform}>
        <path d="M330 252H2000V266H330Z" fill="var(--journey-shade)" />
        <path d="M330 252H2000" stroke="var(--journey-tint)" strokeWidth="4" />
        <path d="M343 266V302M681 266V302M509 266V302M874 266V302M1062 266V302" stroke="var(--journey-glass)" strokeWidth="9" />
      </g>}
      <g transform={'translate(' + start + ' 0)'}>
        <Wayfinding left={fromLeft ? alternative : vehicle} right={fromLeft ? vehicle : alternative} />
      </g>
      <g transform={`translate(${door} 252)`}>
        <g className={fromLeft ? styles.fromLeft : styles.board}>
          <g transform="translate(-45 -81) scale(.55)" fill="var(--print-paper)" stroke="var(--print-ink)"
            strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
            <Traveler boarding facing={fromLeft ? 'right' : 'left'} />
          </g>
        </g>
      </g>
    </g>
  );
}
