import { photoFiles } from './chatPhotos.mjs';

export const destinationIdeas = [
  {
    city: '부산', photo: photoFiles.busan,
    caption: '저녁 먹고 광안리', text: '부산 가요. 저녁 먹고 광안대교 보면서 광안리 해변 좀 걷고 싶어요.',
  },
  {
    city: '경주', photo: photoFiles.gyeongju,
    caption: '동궁과 월지 야경', text: '경주에서 첨성대 보고 저녁 먹고 나서 동궁과 월지까지 걸어갈까 해요.',
  },
  {
    city: '강릉', photo: photoFiles.gangneung,
    caption: '안목해변과 강릉중앙시장', text: '강릉 안목해변 쪽에서 커피 마시고 돌아오는 길에 강릉중앙시장도 들르려고요.',
  },
];

export function destinationKey(city: string) {
  return city.normalize('NFC').trim().toLowerCase()
    .replace(/^일본[\s,·]+(?=(?:교토|삿포로|오사카|후쿠오카|도쿄)시?$)/, '')
    .replace(/^(?:대한민국|한국)[\s,·]+(?=(?:강릉|부산|경주|당진|서산)(?:시|광역시)?$)/, '')
    .replace(/^강원(?:특별자치도|도)[\s,·]+(?=강릉시?$)/, '')
    .replace(/^경상북도[\s,·]+(?=경주시?$)/, '')
    .replace(/(특별자치시|광역시|특별시)$/, '')
    .replace(/^(강릉|부산|경주|교토|삿포로|오사카|후쿠오카|도쿄|당진|서산)시$/, '$1');
}

export function destinationPhoto(city: string) {
  const name = destinationKey(city);
  if (name === '교토') return photoFiles.kyoto;
  return destinationIdeas.find((idea) => idea.city === name)?.photo;
}
