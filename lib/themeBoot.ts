/** 첫 페인트와 오류 화면 모두 저장된 선택을 우선하고, 없으면 기기 설정을 따른다. */
export function applyInitialTheme() {
  let dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  try {
    const saved = localStorage.getItem('theme');
    if (saved) dark = saved === 'dark';
  } catch {
    // 저장소가 차단된 브라우저에서는 기기 설정을 유지한다.
  }
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
}

// 서버가 이 함수를 인라인으로 내보내므로 함수 밖의 값에 의존하지 않는다.
export const THEME_BOOT_SCRIPT = `(${applyInitialTheme.toString()})()`;
