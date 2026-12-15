import { useId } from 'react';

const ink = 'var(--print-navy)';
const blue = 'var(--print-blue)';
const paper = 'var(--print-paper)';
const warm = 'color-mix(in srgb, var(--print-wheat) 55%, var(--print-paper))';

function sceneFor(city: string) {
  if (/삿포로|홋카이도|비에이|후라노|sapporo/i.test(city)) return 'snow';
  if (/도쿄|동경|tokyo/i.test(city)) return 'tower';
  if (/오사카|osaka/i.test(city)) return 'castle';
  if (/후쿠오카|하카타|fukuoka/i.test(city)) return 'river';
  if (/제주|서귀포/.test(city)) return 'island';
  if (/서산|당진|태안/.test(city)) return 'tidal';
  if (/여수|인천|울산|포항|속초|강릉|부산|고베|요코하마|해안|바다/.test(city)) return 'coast';
  return 'valley';
}

function Landmark({ scene }: { scene: ReturnType<typeof sceneFor> }) {
  switch (scene) {
    case 'island':
      return <g>
        <path d="M107 105q47-18 86-17l15-22 19-7 5 5 22-10 21 7 13-3 13 7 12 31q28-2 49 9z" fill={ink} />
        <path d="m211 71-7 19m17-23-6 22m40-28-6 18m15-16-2 30m16-26 2 13m11-14 7 24"
          stroke={blue} strokeWidth="3" opacity=".65" />
        <path fill={ink} d="m99 135 99-9 11 6 50 5 6 4 43-1 60-10 85 20H88Z" />
        <path d="M266 112h42m-28 5h33m-78 10h38" stroke={paper} strokeWidth="2" />
      </g>;
    case 'tidal':
      return <g>
        <path fill={warm} d="M72 110q210-9 330 0-148 0-187 7-49 7 46 5 109-4 168 8-147-5-179 20h-96q34-17 143-23-137 6-113-9z" />
        <path stroke={ink} strokeWidth="2.4" fill="none" d="M236 44q9-2 15 6 3-9 13-10m7-8q5-1 9 4 1-6 8-7m-2 19q7-2 12 4 3-8 11-8m4-8q4-1 7 3 2-5 7-5" />
        <path stroke={ink} strokeWidth="2" d="m202 148-9-19m16 20 2-24m4 24 7-13m-22 13-13-11m136 9 6-21m-12 18 1-20m-6 25-6-14" />
      </g>;
    case 'tower':
      return <g stroke={ink} strokeWidth="2.5" fill="var(--print-cream)">
        <path d="M235 113Q257 85 259 40h4q4 47 26 73h-10q-17-26-34 0zM261 40V11" />
        <path d="M256 35h10v9h-10zm-9 33h30v8h-30z" fill={warm} />
        <path d="m253 64 11-13m5 12-10-12m-7 30 22 13m-2-13-22 13" stroke={blue} />
      </g>;
    case 'castle':
      return <g stroke={ink} strokeWidth="2.2" fill={paper}>
        <path d="m201 114 12-19h94l12 19" fill={ink} />
        {[0, 1, 2].map(i => (
          <g key={i} transform={`translate(260 ${95 - i * 19}) scale(${1 - i * .18} 1)`}>
            <path d="M-39 0v-16h78V0z" />
            <path d="M-49-17q13 2 29-9h40q15 10 29 9l-6 6h-86z" fill={blue} />
            <path d="M-17-13 0-23l17 10" />
            <path d="M-29-7v4m14-4v4M0-7v4m15-4v4m14-4v4" strokeWidth="4" />
          </g>
        ))}
        <path d="M238 27l3 6m38-6-3 6" stroke={warm} strokeWidth="4" />
      </g>;
    case 'river':
      return <g stroke={ink} strokeWidth="2.8">
        <path d="M93 113q148-41 349-5M92 104q145-41 352-5m-305-3v19m69-31v26m104-27v25m74-18v20" fill="none" />
        <path d="M188 81v-35m140 34V43" />
        {[190, 210, 230, 250, 270, 290, 310, 328].map((x, i) =>
          <path key={x} d={`M${x} 48v${8 + Math.min(i, 7-i) * 3}`} stroke={warm} strokeWidth="10" />)}
        <path d="M188 44q62 12 140-1" fill="none" />
      </g>;
    case 'coast':
      return <g stroke={ink} strokeWidth="2.3" fill="none">
        <path d="M40 95q89-1 150-43 76 74 149 0 52 37 149 38M0 95q208-9 520-3"/>
        <path d="M190 113V43m149 0v69" strokeWidth="5" />
        <path d="M222 76v14m83-14v14m-146-20v20m212-20v20" />
        <path d="M252 119v-20l-16 20zm5-12v12h10z" fill={paper} stroke={paper}/>
        <path d="m233 123 6 6h25l7-6z" fill={ink}/>
      </g>;
    default:
      return <g stroke={ink} strokeWidth="2.4">
        <path d="m-10 124 540-23" strokeWidth="5" />
        <g transform="translate(178 78) rotate(-2)">
          <path d="M-4 30V5q0-6 10-6h116q14 0 21 8l20 21q3 6-8 6H-1z" fill={paper} />
          <path d="M133 7h9l13 15h-18zM0 27h156" fill={blue} />
          {Array.from({length: 7}, (_, i) => <rect key={i} x={8+i*17} y="7" width="10" height="11" fill={blue} rx="2" />)}
          <path d="M52 0v33m5-33v33" /><path d="M1 30h144" stroke={warm} />
        </g>
      </g>;
  }
}

/** 가로 카드와 정사각형 썸네일 모두 중앙에 풍경의 주제가 남도록 그린다. */
export default function DestinationLandscape({ city }: { city: string }) {
  const scene = sceneFor(city);
  const sky = useId();
  const water = scene === 'coast' || scene === 'river' || scene === 'island' || scene === 'tidal';
  const winter = scene === 'snow';
  const dusk = scene === 'river';
  const coast = scene === 'coast';
  const sunX = { tower: 325, castle: 184, river: 127, valley: 242, snow: 316, coast: 293, island: 310, tidal: 219 }[scene];
  const urban = scene === 'river' || scene === 'tower';
  return (
    <svg className="size-full" viewBox="0 0 520 150" preserveAspectRatio="xMidYMid slice" aria-hidden
      data-landscape={scene} strokeLinejoin="round" strokeLinecap="round">
      <defs>
        <linearGradient id={sky} x2="0" y2="1">
          <stop stopColor={dusk ? ink : scene === 'tidal' ? warm : urban || winter ? blue : 'var(--print-sky)'} />
          <stop offset=".72" stopColor={winter ? paper : dusk ? blue : coast ? warm : 'var(--print-cream)'} />
        </linearGradient>
      </defs>
      <path fill={`url(#${sky})`} d="M0 0h520v150H0z"/>
      <circle cx={sunX} cy={coast ? 71 : 49} r={dusk ? 13 : coast ? 29 : 21} fill={urban || coast || scene === 'tidal' ? 'var(--print-cream)' : warm} />
      {!urban && !winter && <path fill={paper} opacity=".75" d="M43 42q9-10 25-7 10-24 38-5 9-4 18 5l35 5zm312 13 27-4q14-19 28-6 14-2 20 4l33 5z" />}
      {winter && <path fill={paper} opacity=".8" d="M21 101 120 34l17 15 18-9 45 40 70-49 46 29 17-11 85 59z"/>}
      <path fill={blue} opacity=".45" d="M0 64l63-18 28 10 18-3 45 24 54-19 57 24 39-7 29 4 56-23 9 3 52-19 70 23v81H0z" />
      <path fill={ink} opacity=".75" d="M0 56q55 36 107 17l99 26q45 7 96-4l70-16q27 1 55-11l59 6 34-21v80H0z" />
      {urban && Array.from({length: 20}, (_, i) => (
        <g key={i} transform={`translate(${i*27} ${50+(i*17)%43})`}>
          <path fill={i%3 ? ink : blue} d="M0 65V0h22v65" />
          <path d="M6 9h2m5 0h2M6 16h2m5 0h2M6 26h2" stroke={warm} strokeWidth="2.5" />
        </g>
      ))}
      <path fill={dusk ? ink : water ? blue : winter ? paper : 'var(--print-sky)'} d="M0 106q127-8 226 3l294-7v48H0Z" />
      {water && <path stroke={paper} strokeWidth="2" opacity=".7" d="M30 115h90m-50 15h92m42 6h49m4 5h27m26-15h61m-50-10h11m54 19h105m-43-21h49"/>}
      {dusk && <g stroke={warm} strokeWidth="2.5">
        <path opacity=".8" d="M196 112h26m3 6h9m-10 6h20m14-12h8m-10 6h18m-13 9h21m9-8h12m3-7h25m-19 17h10"/>
        <path fill={ink} d="M162 108q98-20 200-1l-7-6q-104-21-189 0z" />
      </g>}
      <Landmark scene={scene} />
      {winter && <path fill="var(--print-sky)" d="M0 119q126 29 228 11t292-6v26H0Z" />}
      {!winter && !urban && <path transform={coast ? "translate(195 20)" : "translate(-6 8)"} stroke={ink} fill="none" strokeWidth="2" d="M171 35q7-1 11 6 3-6 10-6m4-12q6 0 8 5 4-5 10-5"/>}
      <path fill={ink} d="M0 105q85 10 152 45H0zm520-1q-83 9-149 46h149z"/>
      {scene === 'castle' && <path fill={ink} d="M0 119q19-55 50-22 11-28 42-6 21-17 40 8 26-6 27 13 15 0 23 22l-16 16H0zm520 0q0-42-44-26-12-28-42-4-36-21-37 17-43-6-48 44h171z" />}
      {scene === 'tower' && <path fill={ink} d="M0 145q140-24 268-16l32-3 220 5v19H0z" />}
      {(winter || scene === 'valley') && [26,88,117,174,345,404,477].map((x,i) =>
        <path key={x} fill={ink} transform={`translate(${x} 146) scale(${1+(i%2)*.55})`}
          d="M0-44l-10 19h5l-11 16h11v10H5V-9h11L5-25h5z"/>)}
      {winter && Array.from({length: 48}, (_, i) => <circle key={i} cx={(i*93)%520} cy={(i*41)%125} r="2" fill={paper}/>)}
    </svg>
  );
}
