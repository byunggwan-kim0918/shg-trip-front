/* ThemeInitializer는 하이드레이션 뒤에 돌아서, 이 스크립트가 없으면 다크 사용자도 첫 화면을 라이트로 그린다.
 * 판정 규칙은 ThemeInitializer와 같아야 한다. */
export const THEME_BOOT_SCRIPT = `(function(){try{var s=localStorage.getItem('theme');var t=s?(s==='dark'?'dark':'light'):(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');var d=document.documentElement;if(t==='dark'){d.classList.add('dark')}d.style.colorScheme=t}catch(e){}})()`;
