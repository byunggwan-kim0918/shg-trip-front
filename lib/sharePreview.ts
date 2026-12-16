const size = { width: 1200, height: 630 };
const regionalPhotos: Record<string, string> = {
  busan: '광안리 해변과 광안대교',
  gangneung: '강릉 해안 산책로',
  gyeongju: '경주 동궁과 월지 야경',
  kyoto: '교토 가모가와 풍경',
};

function previewImage(name: string, alt: string) {
  return { url: `/share/${name}-v1.jpg`, ...size, alt };
}

export const defaultShareImage = previewImage('shg-trip', '기차 창밖 풍경과 SHG trip 로고');

export function regionalShareImage(region: string) {
  return Object.hasOwn(regionalPhotos, region)
    ? previewImage(region, regionalPhotos[region])
    : defaultShareImage;
}
