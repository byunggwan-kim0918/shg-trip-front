import { knownCost, periodLabel, TRANSPORT_LABEL, tripPrice, tripStats } from '@/lib/trips/content';
import { displayName } from '@/lib/utils/placeName';
import type { CuratedStop, CuratedTrip } from '@/lib/trips/types';

export type LandingStop = Pick<CuratedStop, 'start' | 'name' | 'move'>;
export type LandingCourse = {
  city: string;
  href: string;
  photo: { src: string; alt: string; width: number; height: number; caption: string };
  note: { start: string; emphasis: string; end: string };
  headline: string;
  highlights: { stop: number; label: string; detail: string }[];
  overview: string;
  days: { price: string; title: string; stops: LandingStop[] }[];
  partySize: number;
};

const COURSE_FEATURES = [
  {
    region: 'gyeongju', slug: '2nights-3days-photo', city: '경주',
    photo: { src: '/landing/shg-demo-gyeongju.jpg', alt: '연못에 비친 동궁과 월지의 야경', width: 960, height: 589, caption: '불 켜질 때쯤, 동궁과 월지' },
    note: { start: '동궁과 월지는 ', emphasis: '밤에', end: ' 가자. 저번엔 낮에만 봤잖아.' },
    headline: '저녁 먹고 동궁과 월지',
    highlights: [{ name: '경주 첨성대', detail: '아침 산책' }, { name: '국립경주박물관', detail: '전시 관람' }, { name: '경주 동궁과 월지 (慶州 東宮과 月池)', detail: '야경' }],
  },
  {
    region: 'kyoto', slug: '1night-2days-food', city: '교토',
    photo: { src: '/landing/shg-demo-kyoto.jpg', alt: '교토 가모가와와 강변 건물', width: 960, height: 637, caption: '해 지기 전, 가모가와' },
    note: { start: '시장에선 조금씩만 먹자. ', emphasis: '저녁은 폰토초', end: '에서 먹고 강 쪽으로 걸으면 되겠다.' },
    headline: '니시키시장에서 폰토초까지',
    highlights: [{ name: '교토고쇼', detail: '정원 산책' }, { name: '니시키시장', detail: '시장 구경' }, { name: '폰토초', detail: '저녁 산책' }],
  },
  {
    region: 'busan', slug: '1night-2days-romance', city: '부산',
    photo: { src: '/landing/shg-demo-busan.jpg', alt: '해변 너머로 보이는 부산의 광안대교', width: 960, height: 541, caption: '부산에서 본 바다' },
    note: { start: '아침에 일광 보고, 점심은 ', emphasis: '청사포', end: '에서 먹자. 저녁엔 광안리로 가고.' },
    headline: '일광에서 아침, 광안리에서 저녁',
    highlights: [{ name: '일광해수욕장', detail: '아침 바다' }, { name: '청사포', detail: '점심' }, { name: '광안리해수욕장', detail: '저녁 바다' }],
  },
  {
    region: 'gangneung', slug: '1night-2days-ocean-cafe', city: '강릉',
    photo: { src: '/landing/coast.jpg', alt: '나무 길 옆 해안으로 밀려오는 파도', width: 768, height: 960, caption: '바닷가 산책로' },
    note: { start: '강문 좀 걷다가 ', emphasis: '초당에서 점심', end: ' 먹자. 경포는 그다음에 가고.' },
    headline: '강문에서 초당을 거쳐 경포로',
    highlights: [{ name: '강문해변', detail: '해변 산책' }, { name: '초당순두부마을', detail: '점심' }, { name: '경포해수욕장', detail: '오후 바다' }],
  },
] as const;

const SHORT_NAMES: Record<string, string> = {
  '경주 동궁과 월지 (慶州 東宮과 月池)': '동궁과 월지',
  '경주 석굴암 [유네스코 세계유산]': '석굴암',
  '경주 불국사 [유네스코 세계유산]': '불국사',
  '경주 첨성대': '첨성대',
};

export function getLandingCourses(trips: CuratedTrip[]): LandingCourse[] {
  return COURSE_FEATURES.flatMap(({ region, slug, highlights, ...feature }) => {
    const trip = trips.find((trip) => trip.region === region && trip.slug === slug);
    const firstDay = trip?.days[0];
    if (!trip || !firstDay?.stops.length) return [];
    const featuredStops = highlights.flatMap(({ name, detail }) => {
      const stop = firstDay.stops.findIndex((item) => displayName(item) === name);
      return stop < 0 ? [] : [{ stop, label: SHORT_NAMES[name] ?? name, detail }];
    }).sort((first, second) => first.stop - second.stop);
    const { stopCount, totalKm, hasUnknownLeg, needsReview, totalCost } = tripStats(trip);
    const overview = [
      periodLabel(trip.nights), TRANSPORT_LABEL[trip.transport], `전체 ${stopCount}곳`,
      !hasUnknownLeg && !needsReview && `${totalKm}km`,
      totalCost != null && `표시된 장소 비용 ${tripPrice(trip, totalCost)} (${trip.partySize}인)`,
    ].filter(Boolean).join(' · ');
    return [{
      ...feature,
      overview,
      highlights: featuredStops,
      href: `/trips/${region}/${slug}`,
      partySize: trip.partySize,
      days: trip.days.map(({ title, stops }) => ({
        title,
        price: tripPrice(trip, knownCost(stops)),
        stops: stops.map((stop) => ({
          start: stop.start,
          name: SHORT_NAMES[stop.name] ?? displayName(stop),
          move: stop.move,
        })),
      })),
    }];
  });
}
