const origin = 'https://tiles.openfreemap.org';
export const styleFor = (dark: boolean) => origin + (dark ? '/styles/dark' : '/styles/positron');
export const tileIndex = origin + '/planet';
export const baseFont = origin + '/fonts/Noto%20Sans%20Regular/0-255.pbf';

let last: { key: string; time: number } | undefined;

// 응답 본문을 앱에 보관하지 않는다. MapLibre가 같은 주소를 사용할 때 브라우저의 HTTP 캐시가 만료를 관리한다.
export function prepareMapAssets(dark: boolean) {
  const style = styleFor(dark);
  const scale = window.devicePixelRatio > 1 ? '@2x' : '';
  const key = style + scale;
  const time = performance.now();
  if (last?.key === key && time - last.time < 60_000) return;
  last = { key, time };

  const options: RequestInit = {
    priority: 'low', referrerPolicy: 'no-referrer', redirect: 'error', signal: AbortSignal.timeout?.(8000),
  };
  const cache = (url: string) => fetch(url, options).then(response => {
    if (response.ok) return response.arrayBuffer();
  }).catch(() => undefined);
  void cache(tileIndex);
  void cache(baseFont);
  void fetch(style, options).then(async response => {
    if (!response.ok) return;
    const { sprite } = await response.json();
    // 스프라이트 버전은 공급자가 바꾼다. 같은 출처의 공개 아이콘만 준비한다.
    if (document.hidden || typeof sprite !== 'string' || !sprite.startsWith(origin + '/sprites/')) return;
    void cache(sprite + scale + '.json');
    void cache(sprite + scale + '.png');
  }).catch(() => undefined);
}
