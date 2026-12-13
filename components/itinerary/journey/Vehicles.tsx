import { useId } from 'react';
import Passenger from './Passenger';
import type { Moment, Vehicle } from './useJourney';
import styles from './vehicles.module.css';

const ink = 'var(--print-ink)';
const white = 'var(--journey-tint)';
const blue = 'var(--print-navy)';
const steel = 'var(--journey-shade)';
const glass = 'var(--journey-glass)';
const lamp = 'var(--journey-sun)';

type RideProps = { moment: Moment; enamel: string; window: string };

function Badge({ x, y }: { x: number; y: number }) {
  return <g transform={`translate(${x} ${y}) scale(.76)`} stroke="none">
    <path d="M-10 5C-1 5-4-6 8-6" stroke={white} strokeWidth="4" fill="none" />
    <circle cx="8" cy="-6" r="4" fill="var(--logo-dot)" />
  </g>;
}

function Wheel({ x, radius = 19 }: { x: number; radius?: number }) {
  return <g transform={`translate(${x} ${-radius}) scale(${radius / 19})`}>
    <circle r="19" fill={ink} />
    <circle r="12" fill={steel} stroke={ink} strokeWidth="2" />
    <g className={styles.spin}>
      <path d="M0-9V9M-9 0H9M-6-6 6 6M-6 6 6-6" stroke={white} strokeWidth="2" />
      <circle r="4" fill={blue} />
    </g>
  </g>;
}

function Train({ moment, enamel, window }: RideProps) {
  return <>
    <path d="M-510-95h-700q-48 0-117 52l-26 25 843 6Z" />
    <path d="M-510-83h-701q-32 0-100 48h801ZM-510-31h-800l-25 10h825Z" fill={blue} stroke="none" />
    <path d="M-510-90h-690M-510-24h-700" stroke={white} />
    {Array.from({ length: 12 }, (_, i) =>
      <rect key={i} x={-555 - 54 * i} y="-76" width="42" height="34" rx="4" fill={window} />)}
    {[-510,-780,-1050].map(x => <g key={x}>
      <rect x={x - 8} y="-95" width="11" height="84" fill={glass} />
      <Wheel x={x - 25} radius={9} /><Wheel x={x + 17} radius={9} />
    </g>)}
    <path d="M-510-14H136L98-6h-608" fill={ink} />
    <path d="M-164-94l-36-15 52-10m-12 0h24" stroke={glass} strokeWidth="2" fill="none" />
    <path d="M-510-95H36c50 0 79 23 123 55q21 13 21 20 0 8-30 8h-660Z" />
    <path d="M-510-83H43l9 48H-510Z" fill={blue} stroke="none" />
    <path d="M-510-31H60l86 10h-656Z" fill={blue} stroke="none" />
    <path d="M-510-90H38M-510-24H100" stroke={white} />
    {[-492,-438,-384,-330,-221,-167,-113].map(x =>
      <rect key={x} x={x} y="-76" width="42" height="34" rx="4" fill={window} />)}
    <rect x="-263" y="-95" width="11" height="84" fill={glass} />
    <path d="M-259-92v76" stroke={steel} strokeDasharray="1 2" />
    <rect x="-60" y="-87" width="21" height="70" rx="3" fill={ink} />
    <g className={moment === 'boarding' ? styles.open : undefined}>
      <rect x="-60" y="-87" width="21" height="70" rx="3" fill={enamel} />
      <rect x="-57" y="-75" width="15" height="32" rx="3" fill={glass} />
    </g>
    <rect x="-29" y="-83" width="70" height="47" rx="6" fill={window} />
    <path d="M62-88q34 5 86 43l-43-7q-14-2-20-9Z" fill={window} />
    <path d="M81-80l17 20 28 7Z" fill={white} stroke="none" opacity=".28" />
    <path d="M151-37l17 8" stroke={lamp} strokeWidth="4" />
    <path d="M-512-10h610" stroke={glass} strokeWidth="7" />
    {[-311,-285,-218,-192,49,75].map(x => <Wheel key={x} x={x} radius={9} />)}
    <g transform="translate(4 -39)"><Passenger moment={moment} /></g>
  </>;
}

function Bus({ moment, window }: RideProps) {
  return <>
    <path d="M-143-101v-6q0-7 10-7h115l14 13Z" />
    <rect x="-167" y="-42" width="329" height="30" rx="4" fill={ink} />
    <path d="M-169-22v-73q0-10 13-10h290q15 0 18 15l11 46v27h-319q-13 0-13-5Z" />
    <path d="M-168-97H135q10 0 12 10l11 40h-326Z" fill={window} />
    <path d="M-168-43H145v22h-313Z" fill={blue} stroke="none" />
    {[-115,-66,-24,40,90,132].map(x => <path key={x} d={`M${x}-96v49`} stroke={ink} strokeWidth="3" />)}
    <path d="M-151-40h28m-28 4h28m-28 4h28m55 4h54" stroke={steel} />
    <path d="M149-86h18v16" strokeWidth="2.5" fill="none" />
    <rect x="163" y="-77" width="8" height="15" rx="3" fill={ink} />
    <rect x="88" y="-95" width="43" height="76" rx="3" fill={ink} />
    <g className={moment === 'door' ? styles.slide : moment === 'boarding' ? styles.open : undefined}>
      <rect x="88" y="-95" width="43" height="76" rx="4" fill={blue} />
      <path d="M92-91h15v54H92Zm20 0h15v54h-15Z" fill={window} />
      <path d="M109-95v76" stroke={ink} strokeWidth="2" />
    </g>
    <path d="M153-32h8" stroke={lamp} strokeWidth="5" />
    <Badge x={11} y={-32} />
    <Wheel x={-103} radius={20} /><Wheel x={64} radius={20} />
    <g transform="translate(6 -48)"><Passenger moment={moment} /></g>
  </>;
}

function Car({ moment, window }: RideProps) {
  return <>
    <path d="M-104-83l9-8h95l13 7m-90-1v-7m47 6v-6" strokeWidth="3" fill="none" />
    <path d="M-136-32v-20l24-28q5-5 20-5H15q16 0 28 10l36 25q47 3 52 19v15l-29 4h-222l-16-5Z" />
    <path d="M-121-53l19-23q3-3 12-3H8v28h-128Z" fill={window} />
    <path d="M-71-81v30m-57 5H96" stroke={glass} strokeWidth="3" />
    <path d="M-134-40h10" stroke="var(--journey-cheek)" strokeWidth="5" />
    <path d="M104-44l22 7-15 1Z" fill={lamp} />
    <path d="M-136-19h266" stroke={glass} strokeWidth="7" />
    <path d="M-115-16a26 26 0 0 1 52 0m122 0a26 26 0 0 1 52 0" fill={ink} />
    <path d="M10-81h11l53 31-10 28H10Z" fill={ink} />
    <g className={moment === 'door' ? styles.swing : undefined}>
      <path d="M10-81h8q13 0 25 10l32 23-16 25H10Z" />
      <path d="M14-78h7q9 0 19 8l27 19H14Z" fill={window} />
      <path d="M18-42h9" strokeWidth="3" />
      <rect x="57" y="-55" width="14" height="8" rx="3" fill={blue} />
    </g>
    <path d="M-63-42h10m-15 17h78" strokeWidth="2" />
    <Wheel x={-89} radius={21} /><Wheel x={85} radius={21} />
    <g transform="translate(-31 -50) scale(.8)"><Passenger moment={moment} /></g>
  </>;
}

function Plane({ moment, window }: RideProps) {
  return <>
    <path d="M-27-33l-69-59h23l111 62" fill={steel} />
    <path d="M-180-12l-29-83h22q6 0 10 6l51 61Z" fill={blue} />
    <Badge x={-175} y={-63} />
    <path d="M-198-24q8-10 41-10H112q29 0 49 19 37 14 37 25 0 16-96 20H-50q-49 0-109-25l-32-10Z" />
    <path d="M-165-3Q-97 13 0 11h197q-6 16-100 18H-51Q-92 30-165-3Z" fill={blue} stroke="none" />
    <path d="M126-28q19 1 33 13h-25Z" fill={window} />
    {[-140,-126,-112,-98,-84,-70,-56,-42,49,63,77,91,105].map(x =>
      <rect key={x} x={x} y="-17" width="7" height="12" rx="3" fill={glass} />)}
    <rect x="-26" y="-32" width="58" height="39" rx="10" fill={window} />
    <path d="M-154-17h-64l29 10h37" />
    <g className={moment === 'boarding' ? styles.wing : undefined}>
      <path d="M32 7l-133 77h-29l73-77" />
      <path d="M-118 72l-13 12h29l23-12Z" fill={blue} />
    </g>
    {moment === 'boarding' && <g className={styles.gear}>
      <path d="M-68 23v31m180-25v25" strokeWidth="4" />
      <g transform="translate(0 58)"><Wheel x={-68} radius={8} /><Wheel x={112} radius={7} /></g>
    </g>}
    <rect x="-15" y="28" width="60" height="24" rx="9" fill={blue} />
    <ellipse cx="40" cy="40" rx="7" ry="12" fill={glass} stroke={white} />
    <g transform="translate(2 4) scale(.81)"><Passenger moment={moment} /></g>
  </>;
}

function Ship({ moment, window }: RideProps) {
  return <>
    <path d="M-108-72l-11-53h37l18 50" fill={blue} />
    <path d="M-114-112h34" stroke={white} strokeWidth="5" />
    <path d="M64-89v-57m-11 19h21m-16-9h11" strokeWidth="2" />
    <path d="M-144-55v-24h25v-21h72v-15H98l22 60Z" />
    <path d="M-55-115h160" stroke={blue} strokeWidth="4" />
    <path d="M-108-89h67m-90 20h211" stroke={glass} strokeWidth="10" strokeDasharray="9 6" strokeLinecap="butt" />
    <path d="M44-106h54l6 18H44Z" fill={window} />
    <path d="M-166-59H96l79-19q-17 46-58 74h-245q-24-11-38-55Z" fill={blue} />
    <path d="M-160-48H98l71-17" stroke={white} strokeWidth="2" fill="none" />
    <path d="M-121-33H66" stroke={lamp} strokeWidth="6" strokeDasharray="1 18" />
    <Badge x={111} y={-35} />
    <rect x="-31" y="-108" width="68" height="48" rx="3" fill={window} />
    <g transform="translate(3 -61)"><Passenger moment={moment} /></g>
    <path className={styles.wake} d="M-205-4l27-5 20 3 10-8 24 7 50-1 43 3 70-5h59l14-4 21-2 14 8-43 5Z" fill={white} stroke="none" opacity=".74" />
  </>;
}

const bodies = { train: Train, car: Car, bus: Bus, plane: Plane, ship: Ship };

export default function Vehicles({ vehicle, moment }: { vehicle: Vehicle; moment: Moment }) {
  const id = useId();
  const Body = bodies[vehicle];
  const enamel = `url(#${id}-body)`;
  return <g transform={vehicle === 'plane' ? 'translate(500 154)' : 'translate(500 246)'}>
    <defs>
      <linearGradient id={id + '-body'} x2="0" y2="1">
        <stop stopColor={white} /><stop offset=".42" stopColor={white} /><stop offset="1" stopColor={steel} />
      </linearGradient>
      <linearGradient id={id + '-window'} x2=".4" y2="1">
        <stop stopColor={glass} /><stop offset=".48" stopColor={blue} />
        <stop offset=".5" stopColor={glass} /><stop offset="1" stopColor={ink} />
      </linearGradient>
    </defs>
    <g className={moment === 'boarding' ? styles.enter : undefined}>
      {(vehicle === 'car' || vehicle === 'bus') && <ellipse cx="0" cy="0" rx={vehicle === 'car' ? 140 : 175} ry="4" fill={ink} opacity=".48" />}
      <g className={styles[vehicle]} fill={enamel} stroke={glass} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
        <g className={moment === 'bump' ? styles.bump : undefined}>
          <Body moment={moment} enamel={enamel} window={`url(#${id}-window)`} />
        </g>
      </g>
    </g>
  </g>;
}
