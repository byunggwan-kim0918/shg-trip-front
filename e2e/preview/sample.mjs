import fukuoka from '../../content/trips/fukuoka/1night-2days-short.json' with { type: 'json' };
import kobe from '../../content/trips/kobe/1night-2days-nightview.json' with { type: 'json' };
import nara from '../../content/trips/nara/1night-2days-temple.json' with { type: 'json' };
import jeonju from '../../content/trips/jeonju/1night-2days-hanok-food.json' with { type: 'json' };
import yokohama from '../../content/trips/yokohama/1night-2days-nightview.json' with { type: 'json' };
import { randomUUID } from 'node:crypto';
import coast from '../../content/trips/gangneung/1night-2days-ocean-cafe.json' with { type: 'json' };
import market from '../../content/trips/gangneung/1night-2days-ktx-food.json' with { type: 'json' };

import busan from '../../content/trips/busan/1night-2days-romance.json' with { type: 'json' };
import kyoto from '../../content/trips/kyoto/1night-2days-food.json' with { type: 'json' };
import gyeongju from '../../content/trips/gyeongju/2nights-3days-photo.json' with { type: 'json' };
import { destinationIdeas } from '../../components/trip-chat/travelIdeas.ts';
import { CHAT_EXAMPLES } from '../../components/landing/chatExamples.ts';
import { gwangalli } from '../../lib/trips/landmarks.ts';

// 좌표·사진과 비용은 공개 코스에서 가져온다. 시각은 대화 예시 기준이며 실제 경로는 제공하지 않는다.
const gangneungStops = [
  [1, '강문해변', '10:00', '11:00', 'Beach', '점심 먹기 전에 해변을 한 바퀴 걷고, 강문솟대다리에서 사진 찍기.'],
  [1, '초당한솔순두부', '11:30', '12:40', 'Korean Restaurant', '엄마랑 순두부로 점심. 식사 후엔 초당마을 쪽으로 걸어간다.', 'TAXI', 8, 2.1],
  [1, '콩밀베이커리', '13:00', '14:00', 'Bakery', '커피 한 잔 마시고 내일 아침에 먹을 빵도 사 둔다.', 'WALK', 12, 0.8],
  [1, '경포해수욕장', '14:30', '16:30', 'Beach', '바람이 세면 백사장 대신 소나무 숲길로.', 'TAXI', 10, 3.2],
  [1, '강릉 S9 스파펜션', '17:00', '17:30', 'Hotel', '짐 풀고 저녁은 숙소 근처에서.', 'TAXI', 8, 1.9],
  [2, '안목해변', '12:00', '14:00', 'Beach', '점심 먹고 커피거리 산책.'],
  [2, '강릉중앙시장', '15:00', '16:40', 'Market', '닭강정 포장. 늦어도 4시 40분엔 시장에서 출발한다.', 'TAXI', 18, 5.6],
  [2, '강릉역', '17:20', '18:00', 'Train Station', '오후 6시 기차. 출발 40분 전에 도착할 예정.', 'TAXI', 12, 2.7],
];
const gyeongjuStops = [
  [1, '경주 첨성대', '09:00', '10:00', 'Landmark', '첨성대에서 박물관 쪽으로 산책.'],
  [1, '국립경주박물관', '10:20', '11:40', 'Museum', '친구랑 신라 전시 보고 점심 먹으러 가기.', 'WALK', 20, 1.4],
  [1, '용문각', '12:00', '13:00', 'Restaurant', '점심 먹고 황리단길에서 쉬기.', 'TAXI', 10, 2.1],
  [1, '황남경주식당', '17:30', '18:15', 'Restaurant', '저녁 5시 반에 두 자리 예약.', 'TAXI', 10, 2.5],
  [1, '경주 동궁과 월지 (慶州 東宮과 月池)', '18:43', '19:40', 'Landmark', '불 켜진 연못을 따라 걷기.', 'WALK', 28, 2],
  [1, '펜션비하우스', '20:30', '21:00', 'Hotel', '체크인.', 'TAXI', 20, 7],
  [2, '경주쿠키', '09:30', '10:00', 'Bakery', '집에 가져갈 쿠키 사기.'],
  [2, '경주 불국사 [유네스코 세계유산]', '11:00', '12:30', 'Landmark', '점심 전에 불국사 한 바퀴.', 'TAXI', 35, 13],
];
const busanStops = [
  [1, '신해운대역', '11:00', '11:15', 'Train Station', '동생이랑 역에서 만나기.'],
  [1, '해운대밀면국밥', '11:40', '12:40', 'Restaurant', '점심은 밀면으로.', 'TAXI', 15, 4],
  [1, '해운대해수욕장', '13:00', '16:30', 'Beach', '해변을 걷다가 근처에서 쉬기.', 'WALK', 15, 1],
  [1, '청사포 해운대 구이', '18:00', '19:30', 'Restaurant', '저녁 6시 조개구이 예약.', 'TAXI', 15, 5],
  [1, gwangalli.name, '20:10', '21:00', 'Beach', '광안대교 불빛 보면서 해변 산책.', 'TAXI', 40, 10],
  [1, '팔라티움 해운대 바이 소노펠리체', '21:30', '22:00', 'Hotel', '해운대 숙소에 체크인.', 'TAXI', 30, 6],
  [2, '카페더뷰티풀', '09:30', '10:30', 'Cafe', '아침 먹고 커피 한 잔.'],
  [2, '이기대해안산책로', '11:20', '13:00', 'Park', '바다를 따라 걷기.', 'TAXI', 30, 10],
  [2, '해운대역', '14:00', '14:30', 'Train Station', '지하철로 이동.', 'TAXI', 35, 10],
];

const categories = { 숙소: 'Hotel', 식당: 'Restaurant', 스시: 'Restaurant', 양식: 'Restaurant', 디저트: 'Cafe', 쇼핑: 'Market' };
const courseStops = course => course.days.flatMap(day => day.stops.map(stop => [
  day.day, stop.name, stop.start, stop.end, categories[stop.kind] ?? 'Landmark', stop.note,
  stop.move?.mode === 'CAR' ? 'TAXI' : stop.move?.mode, stop.move?.minutes, stop.move?.km,
]));
const kyotoWish = '니시키시장에서 군것질하고 저녁엔 폰토초 골목을 걷고 싶어요.';

function makePrompts(city = '', company = '친구와 둘이', anchor = '일요일 저녁 6시 기차') {
  const example = destinationIdeas.find(idea => idea.city === city);
  return [
    ['CITY', '여행지', '다음엔 어디로 갈까요?', city],
    ['DATES', '날짜', '언제부터 언제까지 가세요?', '12월 19일부터 20일까지'],
    ['COMPANY', '동행', '누구랑 가세요?', company],
    ['MOOD', '하고 싶은 일', '가서 뭐 하고 싶으세요?', city === '교토' ? kyotoWish : example?.text ?? '점심 먹고 동네 한 바퀴 걷기'],
    ['TRANSPORT', '이동', '여행 중엔 어떻게 이동하세요?', '가까운 데는 걷고 멀면 택시'],
    ['ANCHORS', '정해둔 것', '미리 끊어 둔 표나 예약한 곳도 있어요?', anchor],
  ];
}

function sample(id, city, title, anchor, sources, stops, country = 'KR') {
  const example = city === '교토'
    ? { company: '친구와 둘이', photo: '/landing/shg-demo-kyoto.jpg' }
    : CHAT_EXAMPLES.find(item => item.city === city) ?? { company: '둘이', photo: null };
  const places = sources.flatMap(source => source.days.flatMap(day => day.stops));
  if (city === '부산') places.push({ ...gwangalli, address: '부산 수영구 광안해변로', imageUrl: example.photo, cost: 0 });
  const steps = stops.map(([dayNumber, name, startTime, endTime, category, notes, mode, minutes, km], index) => {
    const place = places.find(s => s.name === name);
    if (!place) throw new Error(`공개 코스에서 ${name}을 찾을 수 없습니다.`);
    return {
      id: index + 1, stepOrder: index + 1, dayNumber, startTime, endTime, notes,
      place: {
        id: id * 100 + index, name: place.nameKo ?? name.split(' (')[0].split(' [')[0], category, region: city, country, address: place.address,
        latitude: place.lat, longitude: place.lng, imageUrl: place.imageUrl,
        rating: null, priceLevel: null, openingHours: null,
      },
      estimatedCost: place.cost, userNotes: null, alternatives: [], fixed: ['Hotel', 'Train Station'].includes(category),
      transportationMode: mode ?? null, transportationDuration: minutes ?? null,
      transportationDistance: km ?? null, transportationCost: null, travelEstimated: Boolean(mode),
    };
  });

  const summary = {
    id, title, destination: city,
    startDate: '2026-12-19', endDate: '2026-12-20', createdAt: '2026-12-12T09:00:00+09:00',
    status: 'DRAFT', tags: ['1박 2일', example.company], coverImage: example.photo,
  };
  const days = [1, 2].map(dayNumber => {
    const visits = steps.filter(s => s.dayNumber === dayNumber);
    return {
      dayNumber, placeCost: visits.reduce((sum, s) => sum + s.estimatedCost, 0), transportCost: 0,
      unknownTransportLegs: visits.filter(s => s.transportationMode === 'TAXI').length,
    };
  });
  const total = days.reduce((sum, d) => sum + d.placeCost, 0);
  const itinerary = {
    ...summary, steps, storyStatus: 'DONE', qualityNotices: [], totalBudget: null, estimatedCost: null,
    costSummary: {
      days, total, placeCost: total, transportCost: 0, complete: false, travellers: 2, perPerson: null,
      unknownTransportLegs: days.reduce((sum, d) => sum + d.unknownTransportLegs, 0),
      overBudget: null, transportConfirmed: false, placeConfirmed: false, excludes: ['UNPRICED_RIDE'],
    },
  };
  const dayEvents = days.map(({ dayNumber }) => ({
    dayNumber,
    steps: steps.filter(s => s.dayNumber === dayNumber)
      .map(({ place, startTime }) => ({ name: place.name, category: place.category, startTime })),
  }));

  const prompts = makePrompts(city, example.company, anchor);
  const notes = prompts.map(([slot, label, , value]) => ({
    slot, label, value: slot === 'DATES' ? '12월 19일(토) ~ 20일(일) · 1박 2일' : value, notes: [],
  }));
  const nearby = places.filter(p => p.lat && p.lng && !stops.some(s => s[1] === p.name)).map((p, i) => ({
    id: id * 100 + 50 + i, name: p.nameKo ?? p.name, category: p.kind, region: city,
    country, address: p.address, latitude: p.lat, longitude: p.lng, imageUrl: p.imageUrl,
  }));
  if (city === '강릉') {
    const lunch = steps.find(s => s.place.name === '초당한솔순두부');
    lunch.alternatives = ['400년집 초당순두부', '그옛날 초당순두부'].map((name, i) => ({
      id: 100 + i, optionOrder: i + 1, place: nearby.find(p => p.name === name),
      notes: null, estimatedCost: places.find(p => p.name === name).cost,
    }));
  }
  return { summary, itinerary, dayEvents, notes, prompts, nearby };
}

export const samples = [
  sample(9001, '강릉', '엄마랑 강릉, 바다 보고 시장 들렀다 오기', '중앙시장에서 닭강정 포장 후 일요일 18:00 강릉역 출발', [coast, market], gangneungStops),
  sample(9002, '경주', '친구랑 경주, 저녁 먹고 동궁과 월지', '토요일 17:30 저녁 예약, 식사 후 동궁과 월지 야경', [gyeongju], gyeongjuStops),
  sample(9003, '부산', '동생이랑 부산, 저녁 먹고 광안리 산책', '토요일 11:00 신해운대역 도착, 18:00 청사포 조개구이 예약', [busan], busanStops),
  sample(9004, '교토', '교토에서 보낸 주말, 니시키시장과 폰토초', '토요일 저녁 5시 반 교토 비스트로 예약', [kyoto], courseStops(kyoto), 'JP'),
];

// 목록 미리보기는 오늘을 기준으로 현재·예정·완료를 모두 볼 수 있도록 공개 코스의 날짜만 옮긴다.
export function dashboardTrips() {
  const now = new Date();
  const date = offset => new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + offset))
    .toISOString().slice(0, 10);
  const extra = [
    ['후쿠오카', '후쿠오카 골목과 노을', fukuoka, 'JP', 1],
    ['나라', '나라 공원과 오래된 사찰', nara, 'JP', 7],
    ['고베', '고베 항구의 저녁', kobe, 'JP', 15],
    ['전주', '전주 한옥마을 한 바퀴', jeonju, 'KR', -5],
    ['요코하마', '요코하마의 밤 산책', yokohama, 'JP', -23],
  ];
  const trips = samples.map(({ itinerary }, i) => [structuredClone(itinerary), [11, -1, 4, -14][i]]);
  extra.forEach(([city, title, course, country, offset], i) => {
    const { itinerary } = sample(9050 + i, city, title, '', [course], courseStops(course), country);
    itinerary.tags = [course.themeLabel.replace(/^1박\s*2일\s*/, '')];
    trips.push([itinerary, offset]);
  });
  return trips.map(([trip, offset]) => ({
    ...trip, startDate: date(offset), endDate: date(offset + 1),
    status: offset < 0 || offset === 4 ? 'FINALIZED' : 'DRAFT',
  }));
}

const plans = {
  교토: { wish: kyotoWish, stops: '예약: 교토 비스트로 17:30' },
  부산: { wish: '저녁 먹고 광안리에서 광안대교 야경 보기', stops: '예약: 신해운대역 도착 11:00 · 예약: 청사포 조개구이 18:00' },
  경주: { wish: '첨성대, 저녁 먹고 동궁과 월지까지 산책', stops: '예약: 저녁 식사 17:30 · 꼭 갈 곳: 동궁과 월지' },
  강릉: { wish: '안목해변에서 커피 마시고 중앙시장 들르기', stops: '꼭 갈 곳: 중앙시장 · 예약: 강릉역 출발 18:00' },
};

export function createChat() {
  const answers = new Map();
  const history = [];
  const id = randomUUID();
  let editing = null;
  let lastSlot = null;
  let version = 0;

  return (action, body) => {
    const destination = action === 'answers' && body.questionId === 'CITY' ? body.text : answers.get('CITY');
    const selected = samples.find(s => destination?.includes(s.summary.destination));
    const prompts = selected?.prompts ?? makePrompts();
    const plan = selected && plans[selected.summary.destination];
    if (action === 'edits') editing = body.slot === 'EXTRAS' ? 'extra' : body.slot;
    if (action === 'edits/cancel') editing = null;
    if (action === 'answers') {
      const slot = body.questionId;
      lastSlot = slot === 'extra' ? 'EXTRAS' : slot;
      const text = body.text ?? '정해둔 건 없어요';
      const idea = destinationIdeas.find(item => item.text === text);
      if (slot === 'CITY') {
        const city = selected?.summary.destination ?? text;
        if (answers.get('CITY') !== city) {
          answers.delete('MOOD');
          answers.delete('ANCHORS');
        }
        answers.set('CITY', city);
        if (idea) answers.set('MOOD', plan.wish);
        else if (selected && text !== city) answers.set('MOOD', text);
      } else if (slot === 'MOOD' && idea && idea.city === selected?.summary.destination) {
        answers.set(slot, plan.wish);
      } else if (slot === 'ANCHORS' && plan && text === prompts.find(p => p[0] === slot)[3]) {
        answers.set(slot, plan.stops);
      } else if (slot === 'DATES' && text === '12월 19일부터 20일까지') {
        answers.set(slot, '12월 19일(토) ~ 20일(일) · 1박 2일');
      } else if (slot === 'extra' && !editing && answers.has(slot)) {
        answers.set(slot, `${answers.get(slot)} · ${text}`);
      } else {
        answers.set(slot, text);
      }
      history.push({ question: prompts.find(p => p[0] === slot)?.[2] ?? '추가 메모', answer: text });
      editing = null;
    }
    const rows = prompts.map(([slot, label]) => ({
      slot, label, value: answers.get(slot) ?? '아직 미정', notes: [], filled: answers.has(slot),
    }));
    if (answers.has('extra')) rows.push({ slot: 'EXTRAS', label: '추가 메모', value: answers.get('extra'), notes: [], filled: true });
    if (answers.has('CITY') && !selected) rows[0].notes.push('로컬 결과 예시는 부산, 경주, 강릉, 교토만 제공됩니다.');
    const current = editing === 'extra' ? ['extra', '추가 메모', '추가 메모 수정', '']
      : prompts.find(([slot]) => editing ? slot === editing : !answers.has(slot));
    const question = current && {
      id: current[0], slot: current[0] === 'extra' ? 'EXTRAS' : current[0], title: current[2], kind: editing ? 'EDIT' : 'BASE',
      lead: null, description: null, placeholder: ({ DATES: '여행 날짜', COMPANY: '함께 가는 사람', MOOD: '가고 싶은 곳이나 하고 싶은 일', TRANSPORT: '이동 수단', ANCHORS: '장소와 시간' })[current[0]] ?? null,
      examples: current[0] === 'CITY' ? ['부산', '이번 주말에 친구랑 경주 가요.', '강릉에서 하루 자고 올 거예요.', '교토']
        : current[3] ? [current[3]] : [],
      examplesOpen: !editing && current[0] !== 'CITY', tool: current[0] === 'ANCHORS' ? 'NONE' : null, prefill: answers.get(current[0]) ?? null,
    };
    const confirmed = action === 'confirm' && !!selected;
    return {
      id, version: ++version, status: confirmed ? 'CONFIRMED' : question ? 'ASKING' : 'REVIEW',
      history, lastExchange: history.at(-1) ?? null, question: question ?? null,
      summary: { rows, ready: !question && !!selected, fixes: [] }, pending: null,
      back: editing ? 'CANCEL' : lastSlot,
      jobId: confirmed ? 'local-flow-' + selected.summary.id + '-' + Date.now() : null, days: confirmed ? 2 : null,
    };
  };
}
