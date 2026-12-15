/**
 * 첫날은 서비스의 딥블루를 쓰고, 다른 날은 지도에서 서로 구별되는 색을 사용한다.
 * 마커 라벨이 흰색 고정이라 채움을 밝히면 대비가 4.5 아래로 떨어지므로 다크에서는 테두리·경로선만 밝힌다.
 */
export const DAY_COLORS = [
  { bg: '#254d78', border: '#193d67', line: '#37638f', borderDark: '#a6c7ef', lineDark: '#a6cbf7' }, //  1일차 딥블루
  { bg: '#2466a9', border: '#194e87', line: '#2f73b8', borderDark: '#b0d7ff', lineDark: '#78b8fa' }, // 2일차 코발트
  { bg: '#384b87', border: '#273769', line: '#485f9f', borderDark: '#b5c6fa', lineDark: '#95acf2' }, // 3일차 남색
  { bg: '#315b83', border: '#23486a', line: '#47769d', borderDark: '#a5c9f4', lineDark: '#80abcf' },
  { bg: '#394c66', border: '#293e57', line: '#557096', borderDark: '#b2c9e3', lineDark: '#96b1d7' },
];

export function getDayColor(dayNumber: number, isDark = false) {
  const c = DAY_COLORS[(dayNumber - 1) % DAY_COLORS.length];
  return isDark
    ? { bg: c.bg, border: c.borderDark, line: c.lineDark }
    : { bg: c.bg, border: c.border, line: c.line };
}
