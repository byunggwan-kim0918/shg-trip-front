const size = { width: 1200, height: 630 };
const regionalPhotos: Record<string, string> = {
  busan: '광안리 해변과 광안대교',
  gangneung: '강릉 해안 산책로',
  gyeongju: '경주 동궁과 월지 야경',
  kyoto: '교토 가모가와 풍경',
};

function previewImage(filename: string, alt: string) {
  return { url: `/share/${filename}.jpg`, ...size, alt };
}

export const homeShareImage = previewImage('shg-trip-v2', 'SHG trip의 하루 일정. 10시 30분 기차 도착, 11시 40분 해변 산책, 18시 30분 저녁 식사');
export const defaultShareImage = previewImage('travel-v1', '기차 창밖 풍경과 SHG trip 로고');

export function regionalShareImage(region: string) {
  return Object.hasOwn(regionalPhotos, region)
    ? previewImage(`${region}-v1`, regionalPhotos[region])
    : defaultShareImage;
}
