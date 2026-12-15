/**
 * 백엔드는 완성된 문장 배열을 준다. "N일차"를 떼고 마지막 문장(할 일)은 따로 두며,
 * 파싱이 안 되면 화면이 비지 않게 원문을 그대로 통과시킨다.
 */

import { resolveParticles } from './text';

export interface ParsedNotice {
  /** 몇 일차인지. 문장에서 못 읽으면 null(원문 그대로 표시). */
  day: number | null;
  /** 일차를 뗀 본문. 끝의 마침표는 제거한다. */
  text: string;
  /** 본문 뒤에 붙은 마지막 문장(원인이나 할 일). 한 문장짜리 안내면 null. */
  followUp: string | null;
}

export interface QualityNoticeSummary {
  important: ParsedNotice[];
  extra: ParsedNotice[];
  /** 바로 확인해야 할 일정이 있는 날 */
  attentionDays: number[];
}

// 심각도 필드가 없어, 확인한 부가 안내만 접는다. 새 문구나 예약·필수 요청은 바로 보인다.
function isSupplementary({ text, followUp }: ParsedNotice): boolean {
  if (/예약|필수|꼭 가고|피하고|휴무|출발 시각|겹쳐|도착할 수 없/.test(text)) return false;
  if (followUp && !/^(한 곳을 )?대안으로 바꿔 보세요$/.test(followUp)) return false;
  return /^(점심과 저녁이 같은 종류예요|같은 종류 식당이 |카페·디저트가 \d+곳이에요|식사·카페 말고 둘러볼 곳이 없어요)/.test(text)
    || /^요청하신 활동 ['‘“"].+['’”"]의 방문 조건을 충족하지 못했어요$/.test(text)
    || /일정에 넣지 못했어요$/.test(text);
}

/** 끝의 마침표만 떼어낸다. 물음표·느낌표는 의미가 있으므로 남긴다. */
function trimPeriod(s: string): string {
  return s.replace(/\.\s*$/, '').trim();
}

export function parseQualityNotices(notices: string[]): QualityNoticeSummary {
  const items: ParsedNotice[] = [];

  for (const raw of notices) {
    const source = resolveParticles(raw.trim());
    if (!source) continue;

    const m = source.match(/^([1-9]\d*)일차(?:에|는)?\s*(.+)$/);
    if (!m) {
      // 여행 전체는 목록 제목에서 표시하므로 서버가 붙인 범위 표시는 반복하지 않는다.
      const text = source.replace(/^여행 전체\s*·\s*/, '') || source;
      items.push({ day: null, text: trimPeriod(text), followUp: null });
      continue;
    }

    const day = Number(m[1]);
    // 따옴표 안 장소 이름의 마침표("St. Mary")는 문장 경계로 보지 않는다.
    const sentences = m[2].split(/(?<=\.)\s+(?=(?:[^']*'[^']*')*[^']*$)/).map((x) => x.trim()).filter(Boolean);
    const followUp = sentences.length > 1 ? trimPeriod(sentences[sentences.length - 1]) : '';
    const text = sentences.length > 1 ? sentences.slice(0, -1).join(' ') : (sentences[0] ?? m[2]);
    items.push({ day, text: trimPeriod(text), followUp: followUp || null });
  }

  const unique = [...new Map(items.map(item => [JSON.stringify(item), item])).values()];
  const important: ParsedNotice[] = [];
  const extra: ParsedNotice[] = [];
  const attentionDays = new Set<number>();
  for (const item of unique) {
    if (isSupplementary(item)) {
      extra.push(item);
    } else {
      important.push(item);
      if (item.day != null) attentionDays.add(item.day);
    }
  }
  return { important, extra, attentionDays: [...attentionDays] };
}
