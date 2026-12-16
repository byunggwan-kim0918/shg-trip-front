import { Coffee, Croissant, IceCreamCone, Martini, TrainFront, University, Waves } from 'lucide-react';
import type { PlaceArt } from '@/lib/constants/placeIcons';

const navy = 'var(--print-navy)';
const blue = 'color-mix(in srgb, var(--print-blue) 66%, var(--print-navy))';
const sky = 'var(--print-sky)';
const mist = 'color-mix(in srgb, var(--print-mist) 50%, var(--print-paper))';
const white = 'var(--print-paper)';
const cream = 'var(--print-cream)';
const wheat = 'color-mix(in srgb, var(--print-wheat) 45%, var(--print-paper))';

function Table({ icon }: PlaceArt) {
  const bakery = icon === Croissant;
  const drink = icon === Martini;
  const dessert = icon === IceCreamCone;
  const coffee = icon === Coffee;
  return <>
    <path fill={mist} d="M0 0h80v80H0z" />
    <path fill={cream} d="M0 48Q31 55 80 38v42H0z" />
    <path fill={wheat} d="m0 63 80-15v4L0 67zm0 11 80-16v2L0 77z" opacity=".6" />
    <ellipse cx="42" cy="55" rx="26" ry="4.5" fill={blue} opacity=".28" />
    <g stroke={navy} strokeWidth="2">
      {bakery ? (
        <g transform="rotate(-14 40 41)">
          <path fill={wheat} d="M11 46q0-13 11-18c15-10 39-6 45 11q6 16-14 18H26q-15-1-15-11Z" />
          <path d="M12 48c11 5 47 4 55-3m-41-19c0 5 8 11 12 11-4-5-3-9-2-13m7 0c-1 6 6 12 10 12q-4-6-1-10M18 33q2 6 8 7-4-4-2-11" />
          <path d="m18 49 7 6m-1-5 7 6m-1-5 6 5m-1-5 6 5m-1-5 6 5m-1-5 6 5m-1-6 6 5m-1-6 6 5m-1-6 5 4m-48-9h1m17-1h1m6-4h1m13 4h1" stroke={blue} strokeWidth="1" />
          <path d="m7 55 6 1m-4 3 2 1m48 0h3" />
        </g>
      ) : drink ? (
        <>
          <path d="M38 40v17m-12 1q10-3 25 0" />
          <path fill={white} d="M14 21h49L39 43z" />
          <path fill={wheat} stroke="none" d="M26 28h26L39 40z" />
          <path d="m53 14-17 19" />
          <circle cx="47" cy="20" r="5" fill={sky} />
        </>
      ) : dessert ? (
        <g transform="rotate(12 40 40)">
          <path fill={wheat} d="m24 33 15 31 16-31z" />
          <path d="m31 39 12 12m-2-14 7 6m-13 6 12-12" stroke={blue} strokeWidth="1.5" />
          <path fill={white} d="M25 37q-9-7 0-12-2-8 7-10l7-6q10 3 11 9 7 0 6 7 10 14-9 11-6-1-8 4-4 8-7-1-2-4-7-2Z" />
          <path d="M30 26q11-5 18-5m-11-4 5-2" stroke={sky} />
        </g>
      ) : coffee ? (
        <>
          <ellipse cx="38" cy="54" rx="25" ry="5" fill={white} />
          <path d="M53 33c19-7 13 13-2 13m3-10c12-5 8 6-2 7" />
          <path fill={white} d="M20 32q0 23 17 23 18 0 18-23" />
          <ellipse cx="37.5" cy="32" rx="17.5" ry="5.2" fill={white} />
          <ellipse cx="37.5" cy="33.4" rx="14" ry="3.3" stroke="none" fill={wheat} />
          <path stroke={blue} d="M31 24c-5-5 5-7 1-12m9 11c-3-4 4-6 1-9M24 39q3 9 9 12m-5-11q3 8 8 11m-4-10q2 7 7 10" />
        </>
      ) : (
        <>
          <path d="M32 54v4q8 3 16 0v-4" fill={sky} />
          <path fill={white} d="M14 34q4 23 26 23t26-23" />
          <path fill={white} d="M14 34c0-10 53-11 52 0s-53 10-52 0Z"/>
          <path fill={wheat} stroke="none" d="M18 35q25-8 44 0-20 9-44 0Z"/>
          <path d="M20 37c7-6 27-7 40-1m-36 1 8-5 7 2-4 5m3-2 8-5 6 4-2 2" stroke={blue} />
          <path d="M48 35 64 13M52 36l16-20M17 42q22 9 46 0" />
          <path stroke={blue} strokeWidth="1" d="M26 24c-4-4 4-5 0-10m10 9c-6-4 5-7 0-13m9 14c-4-4 3-5 0-9M22 45l8 8m-3-7 9 10m-4-9 9 9m-4-9 9 9m-4-9 8 8m-3-9 7 7m-2-8 6 5" />
        </>
      )}
    </g>
  </>;
}

function Scenery({ group, icon }: PlaceArt) {
  const coast = group === 'nature' && icon === Waves;
  return <>
    <path fill={sky} d="M0 0h80v80H0z" />
    <circle fill={cream} cx="58" cy="21" r="11" />
    <path fill={white} d="M-4 25q6-6 12-5c1-10 18-11 21 0q9-1 14 5zm51 8q8-5 14-4 8-6 14-2l11 6Z" />
    <path fill={blue} d="M0 37l18-8 13 9 17-6 13 9 19-5v44H0z" />
    <path fill={navy} d="M0 38q16 0 30 9l28-5 22-6v44H0z" />
    <path fill={coast ? blue : mist} d="M0 48h80v32H0z" />
    {coast ? <>
      <path fill={cream} d="M0 54q26 16 51 12Q20 75 9 80H0Z" />
      <path fill={white} d="M54 46l-9 12h9zm2-4v16h8z" />
      <path stroke={navy} strokeWidth="2" d="M44 60h21l-3 2H48Z" />
      <path stroke={mist} strokeWidth="1.6" d="M24 55h12m-6 5h8m23 11h10M6 53h11m34 13h5" />
    </> : group === 'nature' || group === 'default' ? <>
      <path fill={sky} d="M0 56l25-4 38 5 17-4v27H0z" />
      <path fill={cream} d="M8 80q5-9 33-15t-6-15q52 8 17 17-19 4-20 13Z" />
      <path fill={navy} d="M0 80v-9l10-3-5-1 7-11H8l8-18 8 18h-4l7 11-7 1q-10 2-20 12Zm41 0 26-12h-9l7-12h-4l8-20 8 20h-3l6 11v13Z" />
    </> : group === 'transport' && icon === TrainFront ? (
      <g stroke={navy} strokeWidth="2.2">
        <path d="M7 80l24-22h18l24 22M14 74h52" fill="none" />
        <rect x="22" y="14" width="36" height="50" rx="9" fill={white} />
        <rect x="26" y="25" width="28" height="17" rx="3" fill={blue} />
        <path d="M34 20h12M40 25v17M22 47h36" />
        <path fill={navy} d="M23 51h34l-3 10H26z" />
        <path stroke={cream} strokeWidth="4" d="M29 55h3m16 0h3" />
      </g>
    ) : group === 'stay' ? (
      <g stroke={navy} strokeWidth="2.2">
        <path d="M10 66V32l12-7 13 7v34zm25 0V17l13-5 19 6v48Z" fill={white} />
        <path d="M22 27v39m26-53v53M7 66h65M34 19l14-5 20 6M10 35l12-6 13 6m1 22 13-2 18 2m-27 9v-7h6v7m6 0v-8" />
        <path d="M12 37v20l7-2V34zm13-3v21l7 2V37zm12-12v32l8-2V19zm15-1v31l12 1V24Z" fill={sky} stroke="none" />
        <path d="M16 37v3m0 6v3m11-12v3m0 6v3m13-25v4m0 5v4m0 5v5m14-22v4m6-3v4m-6 4v4m6-3v4m-6 4v4m6-3v4" strokeWidth="2.2" />
      </g>
    ) : group === 'shopping' ? (
      <g stroke={navy} strokeWidth="2.3">
        <path fill={white} d="M13 65V27h54v38z" />
        <path fill={sky} d="M18 43h23v16H18zm30 0h13v22H48z" />
        <path d="M10 66h60m-41-7V43" />
        <path fill={navy} d="M9 34l7-15h48l7 15q-4 10-10 2-5 8-10 0-5 8-11 0-6 8-11 0-5 8-10 0-6 8-10-2z" />
        <path fill={white} stroke="none" d="M24 20l-4 14q4 8 9 0l2-14zm12 0-1 14q5 8 10 0l-1-14zm13 0 2 14q5 8 9 0l-4-14z" />
      </g>
    ) : icon === Waves ? <>
      <path fill={blue} d="M0 48h80v32H0z" />
      <path fill="none" stroke={navy} strokeWidth="4" d="M0 44h80M8 56a32 24 0 0 1 64 0M8 27v29m64-29v29" />
      <path stroke={mist} strokeWidth="2" d="M10 63h20m14 6h21M30 55h18" />
    </> : icon === University ? <>
      <path fill={cream} stroke={navy} strokeWidth="3" d="M18 37h44v28H18z" />
      <path fill={navy} d="M6 29q17 3 34-14 17 17 34 14l-7 10H13zm6 33h56v6H12zm20-16h16v18H32z" />
    </> : group === 'culture' ? <>
      <path fill={cream} d="M14 36h52v29H14z" />
      <path fill={navy} d="M8 33l32-18 32 18v4H8zm3 29h58v4H11zM6 68h68v3H6z" />
      <path stroke={navy} strokeWidth="5" d="M18 36v28m14 0V36m16 0v28m14 0V36" />
      <circle cx="40" cy="27" r="3" fill={cream} />
    </> : (
      <g stroke={navy} strokeWidth="2.5" transform="rotate(-7 40 40)">
        <path d="M33 28v-6q0-5 5-5h7q4 0 4 5v6" fill={cream} />
        <rect x="15" y="26" width="51" height="36" rx="7" fill={cream}/>
        <path fill={wheat} d="M23 26h6v36h-6zm29 0h6v36h-6z"/>
        <path d="M36 41h10v8H36z" fill={sky}/>
        <path d="m24 64 3 1m26 0 3-1" strokeWidth="4" />
      </g>
    )}
  </>;
}

export default function PlaceIllustration({ art, className }: { art: PlaceArt; className: string }) {
  const table = art.group === 'food';
  return (
    <svg aria-hidden="true" className={className} viewBox="0 0 80 80" fill="none"
      strokeLinecap="round" strokeLinejoin="round" preserveAspectRatio="xMidYMid slice">
      {table ? <Table {...art} /> : <Scenery {...art} />}
    </svg>
  );
}
