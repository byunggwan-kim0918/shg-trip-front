// 라우트 전환과 첫 답변 처리 동안에만 같은 사진을 이어 붙인다. 여행지나 입력 내용은 저장하지 않는다.
type Origin = { box: DOMRect; angle: number; expires: number };
const origins = new Map<string, Origin>();

export function rememberPhoto(id: string, element: HTMLElement | null, angle = 0) {
  origins.delete(id);
  if (!element || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = element.getBoundingClientRect();
  if (!box.width || box.bottom < 0 || box.top > innerHeight) return;
  origins.set(id, { box, angle, expires: performance.now() + 2500 });
}

export function settlePhoto(id: string, element: HTMLElement | null) {
  const from = origins.get(id);
  if (!from || !element) return;
  if (performance.now() > from.expires || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const to = element.getBoundingClientRect();
  if (!to.width || !to.height) return;
  origins.delete(id);
  const x = from.box.left - to.left + (from.box.width - to.width) / 2;
  const y = from.box.top - to.top + (from.box.height - to.height) / 2;
  const scale = Math.min(1.6, from.box.width / to.width);
  element.animate([
    { transform: `translate(${x}px,${y}px) rotate(${from.angle}deg) scale(${scale})` },
    { transform: getComputedStyle(element).transform },
  ], { duration: 420, easing: 'cubic-bezier(.2,.78,.2,1)' });
}
