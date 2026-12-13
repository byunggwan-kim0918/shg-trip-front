type Visit = {
  id: string;
  icon: 'waves' | 'market' | 'pin' | 'train' | 'food' | 'moon' | 'museum' | 'hotel';
  label: string;
  time: string;
  detail: string;
  fixed?: boolean;
  before?: { time: string; detail: string };
};

export type ChatExample = {
  city: string;
  photo: string;
  company: string;
  day: 1 | 2;
  conversation: [string, string, string, string, string];
  visits: Visit[];
};

export const CHAT_EXAMPLES: ChatExample[] = [
  {
    city: '강릉', photo: '/landing/coast.jpg', company: '엄마와 둘이', day: 2,
    conversation: [
      '12월 19일에 엄마랑 강릉 가요. 일요일에 기차 타고 돌아와요.',
      '돌아오는 기차는 몇 시예요?',
      '저녁 6시요. 그전에 안목이랑 중앙시장 둘 다 갈 수 있을까요?',
      '시장에서 점심 드실 건가요?',
      '아뇨, 닭강정만 사 갈 거라 역 가기 직전에 들를게요.',
    ],
    visits: [
      { id: 'sea', icon: 'waves', label: '안목해변', time: '12:00', detail: '점심 · 산책', before: { time: '15:00', detail: '산책' } },
      { id: 'market', icon: 'market', label: '중앙시장', time: '15:00', detail: '닭강정 포장', before: { time: '12:00', detail: '점심' } },
      { id: 'station', icon: 'pin', label: '강릉역', time: '17:20', detail: '도착 목표' },
      { id: 'train', icon: 'train', label: '기차 출발', time: '18:00', detail: '예매', fixed: true },
    ],
  },
  {
    city: '경주', photo: '/landing/shg-demo-gyeongju.jpg', company: '친구와 둘이', day: 1,
    conversation: [
      '19일에 친구랑 경주에서 하루 자고 와요. 동궁과 월지는 꼭 가려고요.',
      '토요일에 또 어디 들르세요?',
      '첨성대랑 박물관이요. 저녁은 다섯 시 반에 예약했어요.',
      '동궁과 월지도 저녁 먹기 전에 보세요?',
      '거긴 불 켜지면 가려고요. 밥 먹고 걸어갈게요.',
    ],
    visits: [
      { id: 'tower', icon: 'pin', label: '첨성대', time: '09:00', detail: '산책' },
      { id: 'museum', icon: 'museum', label: '국립경주박물관', time: '10:20', detail: '전시' },
      { id: 'dinner', icon: 'food', label: '황남경주식당', time: '17:30', detail: '예약', fixed: true },
      { id: 'palace', icon: 'moon', label: '동궁과 월지', time: '18:43', detail: '야경', before: { time: '15:00', detail: '산책' } },
    ],
  },
  {
    city: '부산', photo: '/landing/shg-demo-busan.jpg', company: '동생과 둘이', day: 1,
    conversation: [
      '12월 19일부터 1박 2일로 동생이랑 부산 가요. 숙소는 해운대예요.',
      '토요일에 몇 시쯤 도착하세요?',
      '열한 시쯤요. 해운대도 걷고 청사포에서 조개구이도 먹으려고요.',
      '청사포는 점심때 가세요?',
      '저녁 여섯 시에 예약했어요. 그 전에 해운대에서 놀다가 가려고요.',
    ],
    visits: [
      { id: 'arrival', icon: 'train', label: '신해운대역', time: '11:00', detail: '도착', fixed: true },
      { id: 'beach', icon: 'waves', label: '해운대해수욕장', time: '13:00', detail: '해변 산책', before: { time: '15:30', detail: '해변 산책' } },
      { id: 'port', icon: 'food', label: '청사포', time: '18:00', detail: '예약', before: { time: '12:00', detail: '점심' }, fixed: true },
      { id: 'room', icon: 'hotel', label: '해운대 숙소', time: '20:00', detail: '체크인' },
    ],
  },
];

export function visitsForScene(example: ChatExample, scene: number) {
  return example.visits.map(({ before, ...visit }) => {
    if (scene < 4 && before) return { ...visit, ...before, fixed: false, changed: false };
    return { ...visit, changed: Boolean(before) };
  }).sort((a, b) => a.time.localeCompare(b.time));
}
