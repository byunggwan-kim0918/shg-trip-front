import { useId, type ReactNode } from 'react';
import type { Moment, Vehicle } from './useJourney';
import styles from './scenery.module.css';

const haze = 'var(--journey-haze)';
const paper = 'var(--print-paper)';
const blue = 'var(--print-navy)';
const light = 'var(--journey-sun)';
const pine = 'var(--journey-pine)';
const hill = 'var(--journey-hill)';
const cloud = 'var(--journey-cloud)';

// 넓은 화면에서는 한 폭 밖의 양옆까지 보인다. 한 폭만큼 이동한 뒤에도 빈틈이 없어야 한다.
function Panorama({ seconds, children, air = false }: { seconds: number; children: ReactNode; air?: boolean }) {
  const id = useId();
  return (
    <g className={air ? styles.air : styles.land} style={{ animationDuration: seconds + 's' }}>
      <g id={id}>{children}</g>
      <use href={'#' + id} x="-1000" />
      <use href={'#' + id} x="2000" />
      <use href={'#' + id} x="1000" />
    </g>
  );
}

function Cloud({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`} fill={cloud} opacity=".85">
    <path d="M-14 0 6-5q7-6 19-5 3-10 18-9 8-9 16-6 8-21 32-15 18 1 22 16 9 0 16 9 15-1 22 7l34 7-39 2-52-3-44 4Z" />
    <path d="m-35 7 78-2 38 3-66 2Zm93-49 27-9 46-1-33 3Z" opacity=".65" />
  </g>;
}

function Sky({ flying }: { flying: boolean }) {
  const id = useId();
  return <>
    <defs>
      <radialGradient id={id + '-halo'}>
        <stop stopColor={light} stopOpacity=".32" />
        <stop offset="1" stopColor={light} stopOpacity="0" />
      </radialGradient>
    </defs>
    <circle cx="338" cy="30" r="94" fill={`url(#${id}-halo)`} />
    <circle className={styles.day} cx="338" cy="30" r="16" fill={light} />
    <g className={styles.night} fill={light}>
      <path d="M342 17a14 14 0 1 0 10 19q-17 4-10-19Z" />
      {Array.from({ length: 42 }, (_, i) =>
        <circle key={i} cx={i * 173 % 1000} cy={i * 29 % 109} r={i % 4 === 0 ? 1.15 : .65} />)}
    </g>
    <Panorama seconds={67} air>
      <Cloud x={28} y={104} scale={.7} />
      <Cloud x={218} y={89} scale={.94} />
      <Cloud x={533} y={103} scale={.58} />
      <Cloud x={798} y={122} scale={1.1} />
      {!flying && <path d="M128 54q9 0 12 7 4-7 12-7m4 17q6 0 9 5 4-5 9-5m558-10q10 0 15 8 4-8 14-8" stroke="var(--accent)" strokeWidth="1.4" fill="none" />}
    </Panorama>
    {flying && <>
      <Panorama seconds={18} air>
        <Cloud x={48} y={182} scale={1.65} />
        <Cloud x={466} y={147} scale={1.06} />
        <Cloud x={705} y={192} scale={1.5} />
      </Panorama>
      <Panorama seconds={8} air>
        <Cloud x={15} y={286} scale={1.9} />
        <Cloud x={258} y={272} scale={1.5} />
        <Cloud x={590} y={299} scale={1.8} />
      </Panorama>
      <path className={styles.streak} d="M78 130h99m80 81h38m-110 7h40m572-89h78m14 0h18m-204 76h106" stroke={paper} strokeWidth=".9" />
    </>}
  </>;
}

function Village({ x, y }: { x: number; y: number }) {
  return <g transform={`translate(${x} ${y})`}>
    {[17, 25, 44, 31, 50, 23, 27, 22, 15, 25, 34].map((h, i) =>
      <g key={i} transform={`translate(${i * 19} ${-h})`}>
        <path d={`M0 0h18v${h}H0Z`} fill={i % 2 ? haze : cloud} />
        <path d={`M12 0h6v${h}h-6Z`} fill={pine} opacity=".46" />
        <path d="M-1 0h20m-9-2h6" stroke={pine} strokeWidth="1.6" />
        <path d={`M3 5v${h - 8}m6 0v-${h - 8}`} stroke={pine} opacity=".7" strokeDasharray="1 5" strokeWidth="3" />
        <path d="M3 5v4m6 3v1" stroke="var(--journey-light)" strokeWidth="2" />
      </g>)}
  </g>;
}

function Bridge() {
  return <g transform="translate(98 0)" stroke={cloud} fill="none">
    <path d="M0 165h341M73 176V90m193 86V90" strokeWidth="4" />
    <path d="M0 163q51-12 73-69 95 132 193 0 21 57 75 69" strokeWidth="2" />
    {[40, 28, 18, 10, 6, 5, 6, 10, 18, 28, 40].map((h, i) =>
      <path key={i} d={`M${89 + 16 * i} 165v-${h}`} strokeWidth="1" />)}
    <path d="M0 169H341M20 170h300" stroke={pine} />
    <path d="M1 161H340" stroke={light} strokeWidth="3" strokeDasharray="3 10" strokeLinecap="butt" />
  </g>;
}

function Pagoda() {
  return <g transform="translate(320 76)">
    <path d="M0 38V-25" stroke={pine} strokeWidth="3" />
    {[0, 1, 2, 3, 4].map(index =>
      <g key={index} transform={`translate(0 ${index * 19}) scale(${.7 + index * .1} 1)`}>
        <rect x="-24" width="48" y="9" height="24" fill={cloud} />
        <path d="M-15 17h31" stroke={light} strokeWidth="6" strokeDasharray="5 3" />
        <path d="M-45 5Q-20 6 0-8 29 8 45 5L34 15H-34Z" fill={pine} />
      </g>)}
  </g>;
}

function Shore({ city, sea }: { city: string; sea: boolean }) {
  const id = useId();
  return <>
    <defs>
      <linearGradient id={id} x2="0" y2="1">
        <stop stopColor={haze} />
        <stop offset=".12" stopColor={sea ? 'var(--journey-sea)' : hill} />
        <stop offset="1" stopColor={sea ? blue : pine} />
      </linearGradient>
    </defs>
    <Panorama seconds={44}>
      <path fill="var(--journey-peak)" d="M0 140 26 134 44 125 59 122 117 90 153 83 175 94 201 102 217 99 258 119 283 114 326 136 357 129 396 117 409 103 443 93 455 99 472 93 495 81 529 98 552 104 576 118 635 129 701 106 719 111 756 93 789 80 821 95 834 93 887 126 925 111 940 114 960 126 1000 140V222H0Z" />
    </Panorama>
    <Panorama seconds={28}>
      <path d="M0 162 40 145 75 138 121 141 149 153 198 151 229 137 264 142 306 132 324 126 346 131 379 129 413 144 478 163 544 146 584 149 628 152 664 135 695 118 714 126 740 121 767 139 834 156 871 141 892 151 906 149 946 158 964 159 991 163 1000 162V220H0Z" fill={hill} />
      {city.includes('부산') ? <Bridge /> : city.includes('교토') ? <Pagoda /> : <Village x={87} y={178} />}
      <Village x={734} y={175} />
      {sea && <g transform="translate(616 130) scale(.65)">
        <path d="M-14 69l6-55H8l6 55Z" fill={paper} />
        <path d="M-10 31h20l2 13h-24Zm-5-24L0-3 15 7Zm4 0h22v13h-22Z" fill={blue} />
        <path d="M-5 13H5" stroke={light} strokeWidth="7" />
        <path d="M-51 70q44-31 97 0Z" fill={pine} />
      </g>}
    </Panorama>
    <path d="M-1000 175H2000V300H-1000Z" fill={`url(#${id})`} />
    {sea && <Panorama seconds={11}>
      {Array.from({ length: 20 }, (_, i) =>
        <path key={i} d={`M0 ${178 + i * 6}h1000`} stroke={cloud} opacity={.12 + .08 * (i % 4)}
          strokeDasharray={`${5 + i % 13} ${14 + i % 23} 3 24`} strokeDashoffset={i * 71} />)}
      <path stroke={paper} opacity=".6" fill="none" strokeWidth="1"
        d="M26 186h65m7 0h26m75 10h50m-6 25h48m142-37h57m-12 45h82m58-21h57m77-21h35m17 0h8m62 24h80M8 252h96m18-21h20m42 42h95m66-22h54m86 16h40m175-34h25m56 30h80m34 0h40" />
    </Panorama>}
  </>;
}

function Road({ rail }: { rail: boolean }) {
  return <>
    <Panorama seconds={7}>
      {[80, 136, 720, 751, 878].map((x, i) => (
        <g key={x} transform={`translate(${x} 234) scale(${.58 + i % 3 * .19})`}>
          <path d="M0-78V5" stroke={pine} strokeWidth="5" />
          <path d="M-38-21l15-14-6 1 12-12-12 2 17-19-14 6 13-17-3 1 16-35 15 34h-4l14 15-15-4 17 20-9-2 17 18-12-4 15 12-32-6-13-2Z" fill={pine} />
        </g>
      ))}
      <path d="M0 211H1000M0 218H1000" stroke={haze} strokeWidth="2" />
      <path d="M0 222H1000" stroke={haze} strokeDasharray="3 47" strokeWidth="21" strokeLinecap="butt" />
    </Panorama>
    <path d="M-1000 233H2000V300H-1000Z" fill={pine} />
    {!rail && <path d="M-1000 233H2000V266H-1000Z" fill="var(--journey-asphalt)" />}
    <Panorama seconds={4.4}>
      {rail ? <>
        <path d="M0 251H1000" stroke={cloud} strokeWidth="15" strokeDasharray="13 12" strokeLinecap="butt" />
        <path d="M0 248H1000M0 257H1000" stroke={blue} strokeWidth="5" />
        <path d="M0 245H1000" stroke={paper} strokeWidth=".9" />
      </> : <path d="M0 257H1000" stroke={paper} strokeDasharray="62 38" strokeLinecap="butt" strokeWidth="2.2" />}
    </Panorama>
    <Panorama seconds={3.6}>
      <path d="M0 275 63 267 89 276 134 280 225 273 271 275 320 266 334 273 436 284 485 280 563 288 632 283 722 269 801 277 899 272 974 282 1000 275V300H0Z" fill={hill} />
      <path d="M0 289H1000" stroke={pine} opacity=".72" strokeWidth="24" strokeDasharray="9 17 3 23 4 3 8 3" />
      <path d="M80 279h26m152 2h23m115 9h19m407-10h18m51-10h30" stroke={haze} strokeWidth="3" strokeDasharray="1 9" />
    </Panorama>
  </>;
}

export function Visitor({ moment }: { moment: Moment }) {
  if (moment === 'ducks') return <g stroke={blue} strokeWidth="2" strokeLinejoin="round">
    {[.8, .56, .51].map((size, i) =>
      <g key={size} className={styles.cross} style={{ animationDelay: i * .55 + 's' }}>
        <g transform={`scale(${size})`}>
          <g className={styles.duck}>
            <path d="M-3 4v6h-5m14-6v6H2" />
            <path d="M-4-7c10-9-6-22-12-12q-3 8 2 12C-19 12 13 11 16-6Q9-3-4-7Z" fill={i ? light : paper} />
            <path d="M-16-14l-7 4 8 1" fill={light} />
            <circle cx="-11" cy="-15" r="1" />
          </g>
        </g>
      </g>
    )}
  </g>;
  if (moment === 'bird') return <g className={styles.bird} fill={paper} stroke={blue} strokeWidth="3">
    <path d="M-30 2Q-11 1-4-7 12-21 21-1L33 4 18 7Q-9 15-30 2Z" />
    <path className={styles.flap} d="M9 1Q-13-27-27-20L-7 4" />
    <circle cx="12" cy="-3" r="2" fill={blue} stroke="none" />
  </g>;
  if (moment === 'dolphin') return <g className={styles.dolphin}>
    <path d="M-38 18Q-33-18-10-19L-17-30Q-2-31 5-23 31-20 31-9L42-7Q41 0 21-1 0-4-32 20L-52 25-45 14-51 3Z" fill={blue} />
    <circle cx="20" cy="-12" r="2" fill={paper} />
  </g>;
  return null;
}

export default function Scenery({ city, vehicle }: { city: string; vehicle: Vehicle }) {
  const flying = vehicle === 'plane';
  const ship = vehicle === 'ship';
  const sea = ship || /부산|강릉|여수|인천|제주|속초|양양|후쿠오카|고베|요코하마/.test(city);
  return <g strokeLinecap="round" strokeLinejoin="round">
    <Sky flying={flying} />
    {!flying && <Shore city={city} sea={sea} />}
    {!flying && !ship && <Road rail={vehicle === 'train'} />}
  </g>;
}
