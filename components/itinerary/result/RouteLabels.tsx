import { useEffect, type RefObject } from 'react';
import L from 'leaflet';
import { useMap } from 'react-leaflet';
import type { ItineraryStep } from '@/lib/types/itinerary';
import { displayName } from '@/lib/utils/placeName';
import styles from './workspace.module.css';

type Box = { x: number; y: number; width: number; height: number };
function overlaps(a: Box, b: Box) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

// 경로와 장소 좌표는 그대로 둔다. 번호가 포개지면 가까운 빈자리를 찾아 클릭 영역까지 함께 옮긴다.
function separatePin(origin: L.Point, used: L.Point[], blocked: Box[], width: number, height: number) {
  const clear = (p: L.Point) => used.every(other => p.distanceTo(other) >= 37);
  const unobstructed = (p: L.Point) => !blocked.some(b => overlaps(b, { x: p.x - 19, y: p.y - 19, width: 38, height: 38 }));
  if (origin.x < 0 || origin.y < 0 || origin.x > width || origin.y > height) return origin;
  if (clear(origin) && unobstructed(origin)) return origin;
  for (const radius of [38, 76, 114]) {
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6;
      const p = origin.add(L.point(Math.sin(angle), -Math.cos(angle)).multiplyBy(radius).round());
      if (p.x < 20 || p.x > width - 20 || p.y < 20 || p.y > height - 38 || !clear(p)) continue;
      if (unobstructed(p)) return p;
    }
  }
  return origin;
}

// 움직이는 중에는 Leaflet이 핀과 이름을 함께 옮긴다. 멈춘 뒤 선택한 장소부터 여백을 배정한다.
export default function RouteLabels({ steps, selected, inspecting, markers }: {
  markers: RefObject<Map<number, L.Marker>>;
  steps: ItineraryStep[]; selected: number | null; inspecting: boolean;
}) {
  const map = useMap();
  useEffect(() => {
    const layer = L.DomUtil.create('div', 'leaflet-zoom-hide', map.getPanes().tooltipPane);
    layer.setAttribute('aria-hidden', 'true');
    layer.style.pointerEvents = 'none';
    const labels = steps.flatMap(({ id, place }) => {
      if (!place) return [];
      const el = L.DomUtil.create('span', styles.placeLabel, layer);
      el.textContent = displayName(place);
      // 이름을 눌러도 옆의 핀을 누른 것처럼 동작한다. 키보드 초점은 핀 하나로 유지한다.
      L.DomEvent.disableClickPropagation(el);
      el.onclick = () => markers.current.get(id)?.fire('click');
      el.dataset.selected = String(id === selected);
      return [{ id, el, position: L.latLng(place.latitude, place.longitude) }];
    });

    const controls = map.getContainer().closest('[data-trip-workspace]')
      ?.querySelectorAll<HTMLElement>('[data-trip-info], [data-trip-actions], [data-route-fit], [data-map-detail], .leaflet-control-zoom');
    function layout() {
      const { x: width, y: height } = map.getSize();
      const items = labels.map(item => ({
        ...item, point: map.latLngToContainerPoint(item.position),
        width: item.el.offsetWidth, height: item.el.offsetHeight,
      }));
      const viewport = map.getContainer().getBoundingClientRect();
      // 번호는 펼친 여행 정보의 최대 범위를 항상 비워 둔다. 지명은 지금 보이는 카드만 피한다.
      const reserved: Box[] = [];
      const used: Box[] = Array.from(controls ?? [], el => {
        const box = el.getBoundingClientRect();
        const bounds = { x: box.left - viewport.left, y: box.top - viewport.top, width: box.width, height: box.height };
        if (box.width && el.hasAttribute('data-trip-info')) {
          const style = getComputedStyle(el);
          reserved.push({
            ...bounds,
            width: parseFloat(style.maxWidth) || box.width,
            height: parseFloat(style.maxHeight) || box.height,
          });
        }
        return bounds;
      });
      const obstacles = [...used, ...reserved];
      const pins: L.Point[] = [];
      for (const item of items) {
        const icon = markers.current.get(item.id)?.getElement();
        if (!icon) continue;
        const point = separatePin(item.point, pins, obstacles, width, height);
        const offset = point.subtract(item.point);
        icon.style.translate = offset.x + 'px ' + offset.y + 'px';
        icon.toggleAttribute('data-linked', !!(offset.x || offset.y));
        icon.style.setProperty('--leader-length', Math.hypot(offset.x, offset.y) + 'px');
        icon.style.setProperty('--leader-angle', Math.atan2(-offset.y, -offset.x) + 'rad');
        item.point = point;
        pins.push(point);
        used.push({ x: point.x - 18, y: point.y - 18, width: 36, height: 36 });
      }
      items.sort((a, b) => Number(b.id === selected) - Number(a.id === selected));
      for (const { el, point, width: w, height: h } of items) {
        const { x, y } = point;
        el.style.visibility = 'hidden';
        if (x < 0 || x > width || y < 0 || y > height) continue;
        const right = [x + 22, y - h / 2];
        const left = [x - w - 22, y - h / 2];
        const candidates = x < width / 2 ? [left, right] : [right, left];
        candidates.push([x - w / 2, y - h - 22], [x - w / 2, y + 22]);
        for (const [cx, cy] of candidates) {
          const box = { x: cx - 3, y: cy - 3, width: w + 6, height: h + 6 };
          if (cx < 6 || cy < 6 || cx + w > width - 6 || cy + h > height - 26 || used.some(other => overlaps(box, other))) continue;
          used.push(box);
          L.DomUtil.setPosition(el, map.containerPointToLayerPoint([Math.round(cx), Math.round(cy)]));
          el.style.visibility = '';
          break;
        }
      }
    }

    const observer = new ResizeObserver(layout);
    controls?.forEach(el => observer.observe(el));
    for (const { el } of labels) observer.observe(el);
    layout();
    map.on('moveend resize', layout);
    return () => {
      observer.disconnect();
      map.off('moveend resize', layout);
      layer.remove();
    };
  }, [map, steps, selected, inspecting, markers]);
  return null;
}
