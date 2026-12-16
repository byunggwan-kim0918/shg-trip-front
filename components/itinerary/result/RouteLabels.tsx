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
  for (let radius = 6; radius <= 114; radius += 6) {
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6;
      const p = origin.add(L.point(Math.sin(angle), -Math.cos(angle)).multiplyBy(radius).round());
      if (p.x < 20 || p.x > width - 20 || p.y < 20 || p.y > height - 38 || !clear(p)) continue;
      if (unobstructed(p)) return p;
    }
  }
  return origin;
}

export default function RouteLabels({ steps, selected, inspecting, markers, showNames }: {
  markers: RefObject<Map<number, L.Marker>>;
  steps: ItineraryStep[]; selected: number | null; inspecting: boolean; showNames: boolean;
}) {
  const map = useMap();
  useEffect(() => {
    const layer = L.DomUtil.create('div', '', map.getPanes().tooltipPane);
    layer.setAttribute('aria-hidden', 'true');
    layer.style.pointerEvents = 'none';
    const labels = steps.flatMap(({ id, place, dayNumber }) => {
      if (!place) return [];
      const el = L.DomUtil.create('span', styles.placeLabel + ' leaflet-zoom-animated', showNames ? layer : undefined);
      // 핀이 겹쳐 옮긴 경우의 연결선도 모든 번호보다 아래에 그린다.
      const leader = L.DomUtil.create('span', styles.pinLeader + ' leaflet-zoom-animated', map.getPanes().overlayPane);
      el.textContent = displayName(place);
      // 이름을 눌러도 옆의 핀을 누른 것처럼 동작한다. 키보드 초점은 핀 하나로 유지한다.
      L.DomEvent.disableClickPropagation(el);
      el.onclick = () => markers.current.get(id)?.fire('click');
      el.dataset.selected = String(id === selected);
      return [{
        id, dayNumber, el, leader, position: L.latLng(place.latitude, place.longitude),
        side: '', offset: L.point(0, 0), pinOffset: L.point(0, 0), width: 0, height: 0,
      }];
    });

    const host = map.getContainer().closest('[data-trip-workspace]') ?? map.getContainer();
    const controls = host.querySelectorAll<HTMLElement>('[data-trip-info], [data-trip-dock], [data-route-fit], [data-map-detail], .leaflet-control-zoom');
    function layout(zoom?: L.ZoomAnimEvent) {
      const size = map.getSize();
      const { x: width, y: height } = size;
      // zoomanim은 지도 배율이 바뀌기 전에 발생한다. 핀과 같은 프레임에 도착 좌표를 지정한다.
      const origin = zoom && map.project(zoom.center, zoom.zoom).subtract(size.divideBy(2)).round();
      const items = labels.map(label => {
        const anchor = zoom && origin
          ? map.project(label.position, zoom.zoom).subtract(origin).round()
          : map.latLngToContainerPoint(label.position);
        label.width = label.el.offsetWidth;
        label.height = label.el.offsetHeight;
        return { label, anchor, point: anchor };
      });
      const viewport = map.getContainer().getBoundingClientRect();
      // 번호는 펼친 여행 정보의 최대 범위를 항상 비워 둔다. 지명은 지금 보이는 카드만 피한다.
      const reserved: Box[] = [];
      const used: Box[] = Array.from(controls, el => {
        const box = el.getBoundingClientRect();
        const bounds = { x: box.left - viewport.left, y: box.top - viewport.top, width: box.width, height: box.height };
        if (box.width && el.hasAttribute('data-trip-info')) {
          const style = getComputedStyle(el);
          reserved.push({
            ...bounds,
            height: parseFloat(style.maxHeight) || box.height,
          });
        }
        return bounds;
      });
      const obstacles = [...used, ...reserved];
      const pins: L.Point[] = [];
      for (const item of items) {
        const icon = markers.current.get(item.label.id)?.getElement();
        if (!icon) continue;
        const name = `${item.label.dayNumber}일차 ${icon.title}`;
        const pressed = String(item.label.id === selected);
        if (icon.getAttribute('aria-label') !== name) icon.setAttribute('aria-label', name);
        if (icon.getAttribute('aria-pressed') !== pressed) icon.setAttribute('aria-pressed', pressed);
        const point = separatePin(item.point, pins, obstacles, width, height);
        const offset = point.subtract(item.point);
        item.label.pinOffset = offset;
        icon.style.translate = offset.x + 'px ' + offset.y + 'px';
        const { leader } = item.label;
        leader.hidden = !offset.x && !offset.y;
        if (!leader.hidden) {
          L.DomUtil.setPosition(leader, map.containerPointToLayerPoint(item.anchor));
          leader.style.width = Math.hypot(offset.x, offset.y) + 'px';
          leader.style.setProperty('--leader-angle', Math.atan2(offset.y, offset.x) + 'rad');
        }
        item.point = point;
        pins.push(point);
        used.push({ x: point.x - 18, y: point.y - 18, width: 36, height: 36 });
      }
      if (!showNames) return;
      items.sort((a, b) => Number(b.label.id === selected) - Number(a.label.id === selected));
      for (const { label, point, anchor } of items) {
        const { el, width: w, height: h } = label;
        const { x, y } = point;
        const right = { side: 'right', dx: 22, dy: -h / 2 };
        const left = { side: 'left', dx: -w - 22, dy: -h / 2 };
        const candidates = x < width / 2 ? [left, right] : [right, left];
        candidates.push({ side: 'top', dx: -w / 2, dy: -h - 22 }, { side: 'bottom', dx: -w / 2, dy: 22 });
        // 중심선을 지나도 기존 방향에 자리가 있으면 지명을 반대편으로 옮기지 않는다.
        candidates.sort((a, b) => Number(b.side === label.side) - Number(a.side === label.side));
        const placement = candidates.find(({ dx, dy }) => {
          const box = { x: x + dx - 3, y: y + dy - 3, width: w + 6, height: h + 6 };
          if (x < 0 || y < 0 || x > width || y > height ||
            box.x < 3 || box.y < 3 || box.x + box.width > width - 3 || box.y + box.height > height - 23 ||
            used.some(other => overlaps(box, other))) return false;
          used.push(box);
          return true;
        });
        // 새로 나타나거나 방향이 바뀐 이름은 이동이 끝난 뒤에만 보여 핀 위를 가로지르지 않게 한다.
        const movingSide = zoom && (label.side !== placement?.side || el.style.visibility === 'hidden');
        if (!placement || movingSide) {
          el.style.visibility = 'hidden';
          continue;
        }
        const position = point.add(L.point(placement.dx, placement.dy).round());
        label.side = placement.side;
        label.offset = position.subtract(anchor);
        L.DomUtil.setPosition(el, map.containerPointToLayerPoint(position));
        el.style.visibility = '';
      }
    }

    // 핀치 중에는 크기를 다시 읽지 않는다. 다른 핀을 가릴 이름만 손을 뗄 때까지 숨긴다.
    function followZoom(event: L.LeafletEvent) {
      if (!('pinch' in event)) return;
      const anchors = labels.map(label => map.latLngToLayerPoint(label.position));
      const used: Box[] = anchors.map((anchor, i) => {
        const { x, y } = anchor.add(labels[i].pinOffset);
        return { x: x - 18, y: y - 18, width: 36, height: 36 };
      });
      labels.forEach(({ el, leader, offset, width, height }, i) => {
        if (!leader.hidden) L.DomUtil.setPosition(leader, anchors[i]);
        if (!showNames || el.style.visibility === 'hidden') return;
        const point = anchors[i].add(offset);
        const box = { x: point.x, y: point.y, width, height };
        if (used.some(other => overlaps(box, other))) {
          el.style.visibility = 'hidden';
          return;
        }
        used.push(box);
        L.DomUtil.setPosition(el, point);
      });
    }
    const refresh = () => layout();
    const observer = new ResizeObserver(refresh);
    controls.forEach(el => observer.observe(el));
    if (showNames) for (const { el } of labels) observer.observe(el);
    layout();
    map.on('zoomanim', layout);
    map.on('zoom', followZoom);
    map.on('moveend resize', refresh);
    return () => {
      observer.disconnect();
      map.off('zoomanim', layout);
      map.off('zoom', followZoom);
      map.off('moveend resize', refresh);
      for (const { leader } of labels) leader.remove();
      layer.remove();
    };
  }, [map, steps, selected, inspecting, markers, showNames]);
  return null;
}
