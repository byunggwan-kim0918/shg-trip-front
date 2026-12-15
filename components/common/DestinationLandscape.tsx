import { useId } from 'react';

const navy = 'var(--print-navy)';
const cream = 'var(--print-cream)';
const white = 'var(--print-paper)';
const sand = 'color-mix(in srgb, var(--print-wheat) 52%, var(--print-mist))';
const slate = 'color-mix(in srgb, var(--print-navy) 72%, var(--print-wheat))';
const mist = 'color-mix(in srgb, var(--print-sky) 56%, var(--print-cream))';

function sceneFor(city: string) {
  if (/삿포로|홋카이도|비에이|후라노|sapporo/i.test(city)) return 'snow';
  if (/도쿄|동경|tokyo/i.test(city)) return 'tower';
  if (/오사카|osaka/i.test(city)) return 'castle';
  if (/후쿠오카|하카타|fukuoka/i.test(city)) return 'river';
  if (/제주|서귀포/.test(city)) return 'island';
  if (/서산|당진|태안/.test(city)) return 'tidal';
  if (/전주|한옥|안동/.test(city)) return 'village';
  if (/요코하마|항구|yokohama/i.test(city)) return 'harbor';
  if (/여수|인천|울산|포항|속초|강릉|부산|고베|해안|바다/.test(city)) return 'coast';
  return 'valley';
}

function Skyline({ scene }: { scene: ReturnType<typeof sceneFor> }) {
  switch (scene) {
    case 'tower':
      return <g>
        <path d="M134 159Q158 122 161 63h3q4 60 26 96h-8q-19-38-40 0z" />
        <path d="M162 65V35M157 67h11M151 103h23" stroke="currentColor" strokeWidth="2" />
        <path d="M158 70h9m-14 36h20m-18 8 17 15m-19 0 17-15" fill="none" stroke={sand} />
      </g>;
    case 'castle':
      return <g transform="translate(144 143)">
        <path d="M-62 13L-42-4H37L58 13z" />
        {[0, 1, 2, 3].map(i => (
          <g key={i} transform={`translate(0 ${-i * 12}) scale(${1 - i * .17} 1)`}>
            <path fill={cream} d="M-34 0v-12h68V0z" />
            <path d="M-34 0v-12h13V0zm-10-14q16 1 26-8h36q12 9 26 8l-6 4h-76z" />
            <path d="M-17-10 0-21 17-10" fill={cream} />
            <path d="M-13-7v4m7-4v4M1-7v4m7-4v4m7-4v4m7-4v4" stroke="currentColor" strokeWidth="2" />
          </g>
        ))}
      </g>;
    case 'river':
      return <g>
        <path d="M0 136q123-17 240 0v7Q118 126 0 143zm37 2h5v17h-5zm80-7h6v25h-6zm82 6h5v20h-5z" />
        <path d="M0 131q123-17 240 0m-190-4v-8m130 8v-8" stroke="currentColor" fill="none" />
        <path d="M25 146h13m16-4h24m8 1h20m40-1h20m9 0h6" stroke={cream} opacity=".75" />
      </g>;
    case 'village':
      return <g>
        <path d="M0 134q20 0 42-20h29q12 17 39 20l-5 4v22H0zm104-5q32-3 44-20h29q11 18 46 19l-9 7v25H112z" opacity=".66" />
        <path d="M0 152q48 5 82-24h41q24 23 84 24l-15 7v22H2zM146 173q34-4 66-27h28v39h-94z" />
        <path d="M18 162h22v11H18zm29 0h18v11H47zm28 0h18v11H75zm54 0h22v11h-22zm28 0h18v11h-18z" fill={sand} />
      </g>;
    case 'harbor':
      return <g>
        <path d="M20 154l77-1-10 7H32zm44-8V83l-31 63zm4-47v47h21z" />
        <path fill={cream} d="M143 170l63-2-7 5h-48zm38-4V93l-32 73zm4-48v48h16z" />
        <path d="M120 180h62m-60 6h41" stroke={cream} opacity=".72" />
      </g>;
    case 'coast':
      return <g stroke="currentColor">
        <path d="M-5 138Q23 134 56 93q61 80 128 0 29 39 62 42M0 143q106-6 240-2" fill="none" strokeWidth="2" />
        <path d="M56 155V88m128 0v67" strokeWidth="3" />
        <path d="M31 119v23m40-32v30m15-17v17m15-10v10m49-17v17m15-29v29m44-19v21" />
      </g>;
    case 'island':
      return <path d="M0 156q58-23 81-24l16-22 24-6 4 3 30-6 18 5 8-4 19 8 13 30 27 7v10z" />;
    case 'tidal':
      return <g>
        <path d="M0 160q216-10 240 1-146 0-162 15-13 7 68 6 63-1 94 11v27h-46q39-21-71-25-109-4-96-19 8-9 54-13H0z" fill={sand} opacity=".78" />
        <path d="M148 86q8-2 12 4 2-7 10-8m11-7q6-1 8 3 1-5 7-6m-25 24q4 0 7 3 1-4 6-5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      </g>;
    case 'snow':
    case 'valley':
      return <g>
        <path d="M0 191Q78 160 140 182T240 176V220H0Z" opacity=".36" />
        <path d="M0 185Q45 163 87 176L147 220H0Z" opacity=".76" />
        {[18, 34, 45, 58, 75, 82, 197, 205, 221, 233].map((x,i) =>
          <path key={x} transform={`translate(${x} ${181 + i%3*4}) scale(${.6 + (i*7%5)/5})`}
            d="M0-43-3-28h1l-4 11h2L-9-3l8-1V1H1V-4L9-3 4-17h2L2-28h1z" />)}
      </g>;
  }
}

export default function DestinationLandscape({ city, variant = 0 }: { city: string; variant?: number }) {
  const scene = sceneFor(city);
  const id = useId();
  const urban = scene === 'river' || scene === 'tower';
  const snow = scene === 'snow';
  const alternate = variant % 2 === 1;
  const ridge = scene === 'valley' || snow || scene === 'castle' || scene === 'village';
  const shore = scene === 'coast' || scene === 'harbor';
  const evening = !snow && (urban ? !alternate : alternate);
  const top = scene === 'village' || scene === 'tidal' ? sand
    : shore ? 'var(--print-sky)' : evening ? slate : mist;
  const horizon = scene === 'village' || shore ? cream : evening ? sand : snow ? white : cream;
  const ink = evening ? navy : slate;
  return (
    <svg className="size-full" viewBox="0 0 240 220" preserveAspectRatio="xMidYMid slice" aria-hidden
      data-landscape={scene} color={ink} fill="currentColor" strokeLinejoin="round" strokeLinecap="round">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor={top} />
          <stop offset=".63" stopColor={horizon} />
          <stop offset=".72" stopColor={snow ? white : mist} />
          <stop offset="1" stopColor={snow ? mist : evening ? slate : 'var(--print-blue)'} />
        </linearGradient>
      </defs>
      <path fill={`url(#${id})`} d="M0 0h240v220H0z" />
      {(scene === 'castle' || scene === 'tidal' || (evening && scene !== 'village')) &&
        <circle cx={scene === 'castle' || scene === 'tower' || alternate ? 69 : 166} cy={evening ? 76 : 81}
          r={evening ? 15 : 21} fill={evening ? cream : white} opacity=".87" />}
      {ridge && (
        <g transform={alternate ? 'translate(240 0) scale(-1 1)' : undefined}>
          <path d="M0 110L44 91 53 93 82 77 94 80 115 66 144 89 151 87 193 112 240 93V155H0Z" opacity={snow ? .38 : .14} />
          {snow && <path d="m82 77 12 3 21-14 29 23 7-2 21 13-30-6-15-9 7 12-22-19-13 17 2-9-27 11z" fill={white} />}
          <path d="M0 92Q48 98 88 120L113 115 136 119 184 97 202 102 240 85V155H0Z" opacity=".27" />
          <path d="M0 116Q34 113 87 139L122 144 193 124 240 115V155H0Z" opacity=".46" />
        </g>
      )}
      {!ridge && <g opacity={urban ? .4 : .68}>
        <path d="M0 135Q31 130 44 117L56 119 96 136Q125 136 148 128L166 129 197 115 215 118 240 111V154H0Z" opacity=".48" />
        <path d="M0 132Q33 131 69 146L136 148Q183 131 240 139V154H0Z" />
      </g>}
      {urban && <g opacity=".72">
        <path d="M0 154V91h14v19h8V80h19v31h6V94h16v28h13v-17h25v9h15v-9h9v23h50v-12h14V89h17v20h8V71h17v26h9v57z" />
        <path stroke={cream} strokeWidth="1.5" opacity=".8" d="M2 99h6m-4 5h4m19-17h9m-9 4h5m-5 15h9m17-3h3m-3 5h5m25 4h10m-10 4h6m104-21h9m-9 8h4m-4 4h7m19-29h7m-7 7h3m-3 6h7m-7 21h7" />
      </g>}
      <Skyline scene={scene} />
      {scene === 'village' && <path d="M0 178Q139 177 240 168V220H0Z" opacity=".68" />}
      {!snow && scene !== 'valley' && scene !== 'village' && <>
        <path d="M0 164h38m13-4h28m42 7h57m-21 7h40m-93 10h29m73-24h34m-15 32h15M33 201h42m-12-9h38m43 19h53"
          stroke={cream} opacity=".62" strokeWidth="1.4" />
        {urban && <path d="M0 148l76 14-76 32zm240-2-69 18 69 24z" opacity=".82" />}
        {shore && <path d="M0 169q43 18 104 22l-43 6 105 23H0Z" opacity=".78" />}
        {scene === 'castle' && <path d="M240 159q-14-4-22 14-21-5-32 16-10-4-24 8-17-1-23 23h101z" opacity=".8" />}
      </>}
    </svg>
  );
}
