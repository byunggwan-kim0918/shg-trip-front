/**
 * LLM 텍스트에는 em-dash·en-dash가 섞여 오고 DB를 고쳐도 다음 생성분에 다시 들어오므로
 * 표시 시점에 하이픈으로 통일한다(ai-tells §9.G).
 */
export function normalizeText(s: string | null | undefined): string {
  if (!s) return '';
  return s
    .replace(/\s*—\s*/g, ' - ')  // em-dash
    .replace(/\s*–\s*/g, ' - ')  // en-dash
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** 서버의 괄호형 조사를 표시할 때만 바꾼다. 닫는 따옴표·괄호는 발음에서 제외한다. */
export function resolveParticles(text: string): string {
  return text.replace(/([가-힣0-9])(['"’”」』〉》)\]]*)(을\(를\)|은\(는\)|이\(가\)|과\(와\))/g,
    (_, last: string, quotes: string, pair: string) => {
      const final = /[0-9]/.test(last) ? '013678'.includes(last) : (last.charCodeAt(0) - 0xac00) % 28 !== 0;
      return last + quotes + (final ? pair[0] : pair[2]);
    });
}
