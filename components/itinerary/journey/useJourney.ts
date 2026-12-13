import { useEffect, useState, useSyncExternalStore } from 'react';

const vehicles = ['train', 'car', 'bus', 'plane', 'ship'] as const;
export type Vehicle = typeof vehicles[number];
export type Moment = 'boarding' | 'ride' | 'door' | 'surprise' | 'laugh' | 'nap' | 'wave' | 'wind' | 'camera' | 'bird' | 'dolphin' | 'bump' | 'map' | 'ducks';

// 작업마다 임의로 발급한 ID를 이용한다. 같은 여행의 재연결, 테마 전환, 새로고침은 선택을 유지한다.
function pickRoute(jobId: string, city: string, country?: string) {
  const options: readonly Vehicle[] = /제주|서귀포/.test(city) ? ['plane', 'ship', 'car', 'bus']
    : country === 'KR' ? ['train', 'car', 'bus']
    : country ? ['plane', 'ship', 'train']
    : vehicles;
  let hash = 2166136261;
  for (const char of jobId) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  const seed = hash >>> 0;
  const vehicle = options[seed % options.length];
  const others = options.filter(ride => ride !== vehicle);
  const alternative = others[Math.floor(seed / options.length) % others.length];
  return { vehicle, alternative };
}

const rideKey = 'shg.journey.vehicle';

export function useVehicle(jobId: string, city: string, country?: string) {
  // 새로고침 직후 여행 메모를 다시 받기 전에도 원래 타던 탈것을 유지한다.
  const [route] = useState(() => {
    const saved = sessionStorage.getItem(rideKey);
    const vehicle = vehicles.find(ride => saved === jobId + '/' + ride);
    return vehicle ? { vehicle, alternative: null } : pickRoute(jobId, city, country);
  });
  useEffect(() => {
    sessionStorage.setItem(rideKey, jobId + '/' + route.vehicle);
  }, [jobId, route.vehicle]);
  return route;
}

const motion = () => window.matchMedia('(prefers-reduced-motion: reduce)');
function subscribe(callback: () => void) {
  const query = motion();
  query.addEventListener('change', callback);
  return () => query.removeEventListener('change', callback);
}

export function useReducedMotion() {
  return useSyncExternalStore(subscribe, () => motion().matches, () => true);
}

export const BOARDING_MS = 5600;

type Beat = [Moment, number];
const stories = {
  nap: [['nap', 2350], ['surprise', 650], ['laugh', 1500]],
  wind: [['wind', 1750], ['laugh', 1800]],
  wave: [['wave', 2700]],
  camera: [['camera', 2150], ['laugh', 1600]],
  bird: [['bird', 3000], ['wave', 1700]],
  dolphin: [['dolphin', 2600], ['laugh', 1650]],
  ducks: [['ducks', 3540], ['wave', 1850]],
  bump: [['bump', 950], ['surprise', 580], ['laugh', 1500]],
  map: [['map', 2900], ['laugh', 1450]],
} satisfies Record<string, Beat[]>;

function createPlaylist(vehicle: Vehicle, departing: boolean) {
  const road = vehicle === 'car' || vehicle === 'bus';
  const queue: Beat[] = [];
  const library: Beat[][] = [stories.camera, stories.nap, stories.wave, stories.map];
  if (vehicle !== 'plane') library.push(stories.wind);
  if (vehicle === 'ship') library.push(stories.dolphin);
  else if (vehicle !== 'plane') library.push(stories.bird);
  if (road) library.push(stories.ducks);
  if (road || vehicle === 'plane') library.push(stories.bump);

  // 문이 걸리는 장면은 승차할 때만. 무작위 장면은 한 바퀴 돌 때까지 중복하지 않는다.
  if (departing && road && Math.random() < .36) queue.push(['door', 2150], ['laugh', 1500]);
  let pool: Beat[][] = [];
  let previous: Beat[] | undefined;
  return () => {
    if (!queue.length) {
      if (!pool.length) pool = [...library];
      const available = pool.filter(item => item !== previous);
      previous = available[Math.floor(Math.random() * available.length)];
      pool.splice(pool.indexOf(previous), 1);
      queue.push(['ride', 1400 + Math.random() * 2300], ...previous);
    }
    return queue.shift()!;
  };
}

export function useJourney(vehicle: Vehicle, reduced: boolean, departing: boolean) {
  const [moment, setMoment] = useState<Moment>(departing && !reduced ? 'boarding' : 'ride');
  useEffect(() => {
    if (reduced) return;
    const next = createPlaylist(vehicle, departing);
    let timer = setTimeout(advance, departing ? BOARDING_MS : 0);
    function advance() {
      const [action, duration] = next();
      setMoment(action);
      timer = setTimeout(advance, duration);
    }
    return () => clearTimeout(timer);
  }, [vehicle, reduced, departing]);
  return reduced ? 'ride' : moment;
}

// 예를 들어 서버의 20 → 50 신호가 오면 확인된 30, 40, 50 표지를 순서대로 지난다.
export function useMilestone(target: number, reduced: boolean) {
  const [shown, setShown] = useState(target);
  useEffect(() => {
    if (target <= shown || target === 100) return;
    const timer = setTimeout(() => setShown(!shown || reduced ? target : shown + 10), !shown || reduced ? 0 : 720);
    return () => clearTimeout(timer);
  }, [shown, target, reduced]);
  return reduced || target === 100 ? target : shown;
}
