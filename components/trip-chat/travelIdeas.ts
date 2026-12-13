export const destinationIdeas = [
  {
    city: '부산', photo: '/landing/shg-demo-busan.jpg',
    caption: '저녁 먹고 광안리', text: '부산 가요. 저녁 먹고 광안대교 보면서 광안리 해변 좀 걷고 싶어요.',
  },
  {
    city: '경주', photo: '/landing/shg-demo-gyeongju.jpg',
    caption: '동궁과 월지 야경', text: '경주에서 첨성대 보고 저녁 먹고 나서 동궁과 월지까지 걸어갈까 해요.',
  },
  {
    city: '강릉', photo: '/landing/coast.jpg',
    caption: '안목해변과 중앙시장', text: '강릉 안목해변 쪽에서 커피 마시고 돌아오는 길에 중앙시장도 들르려고요.',
  },
];

export function destinationPhoto(city: string) {
  const name = city.split(' (')[0];
  if (name === '교토') return '/landing/shg-demo-kyoto.jpg';
  return destinationIdeas.find((idea) => idea.city === name)?.photo;
}
