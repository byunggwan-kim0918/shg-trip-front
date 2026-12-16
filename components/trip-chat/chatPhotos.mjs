export const photoFiles = {
  busan: '/landing/shg-demo-busan.jpg',
  gyeongju: '/landing/shg-demo-gyeongju.jpg',
  gangneung: '/landing/coast.jpg',
  kyoto: '/landing/shg-demo-kyoto.jpg',
  keepsake: '/landing/street.jpg',
};

export function thumbnail(path) {
  return path.replace('/landing/', '/landing/small/').replace(/\.jpg$/, '.webp');
}
