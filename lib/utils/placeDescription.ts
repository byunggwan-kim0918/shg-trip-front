import type { ItineraryStep } from '@/lib/types/itinerary';
import { formatDuration, toMinutes } from './format';
import { normalizeText, resolveParticles } from './text';

interface DescribedPlace {
  name: string;
  country?: string | null;
  description?: string | null;
}

const FOREIGN_SCRIPT = '[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}]';
const FOREIGN_SCRIPT_RUN = new RegExp(`${FOREIGN_SCRIPT}+`, 'gu');
const FOREIGN_SCRIPT_IN_WORD = new RegExp(`[가-힣]${FOREIGN_SCRIPT}|${FOREIGN_SCRIPT}[가-힣]`, 'u');

/**
 * 한글 낱말에 한자·가나가 섞인 국내 설명("适합니다")인지. 정본은 백엔드 BatchEnrichScheduler.mixesForeignScript이고,
 * 그 규칙이 생기기 전에 저장된 설명을 화면에서 거른다. 해외 장소는 현지어 이름에 조사가 붙어 판정하지 않는다.
 */
function mixesForeignScript(text: string, place: DescribedPlace): boolean {
  if (place.country && place.country !== 'KR') return false;
  // 이름에 든 한자("석불사 (石佛寺)")를 따라 쓴 정상 설명까지 숨기지 않게 이름 글자는 빼고 본다.
  const nameRuns = place.name.match(FOREIGN_SCRIPT_RUN) ?? [];
  const checked = nameRuns.reduce((s, run) => s.split(run).join(''), text);
  return FOREIGN_SCRIPT_IN_WORD.test(checked);
}

/** 화면에 보일 장소 설명. 없거나 글자가 깨진 설명이면 null이다. */
export function placeDescription(place: DescribedPlace | null | undefined): string | null {
  const text = normalizeText(place?.description);
  if (!place || !text || mixesForeignScript(text, place)) return null;
  return text;
}

const CATEGORY_ONLY = /^(식당|음식점|맛집|국밥|면 요리|두부 요리|카페|베이커리|빵집|쇼핑|시장|관광지|명소|박물관|미술관|산책|공원|restaurant|cafe|shopping mall)[.!]?$/i;

function activityFor(label: string, start: number | null) {
  if (/식당|음식점|맛집|국밥|면 요리|두부 요리|restaurant/i.test(label)) {
    // 서버에서 식사 목적을 받지 못하면 점심 인정 범위 밖의 끼니를 추정하지 않는다.
    return start != null && start >= 630 && start <= 810 ? '점심 식사' : '식사';
  }
  if (/카페|cafe/i.test(label)) return '카페에서 쉬어 가기';
  if (/시장|쇼핑|shopping mall/i.test(label)) return '둘러보기';
  if (/박물관|미술관/i.test(label)) return '전시 관람';
  if (/산책|공원/.test(label)) return '산책';
  return '머무는 시간';
}

/** 상세 설명이 늦게 올 때는 실제로 배정된 시간만 사용한다. */
export function stepCopy(step: ItineraryStep) {
  const note = step.notes?.trim();
  const story = note && note !== step.placeNote?.trim() && !CATEGORY_ONLY.test(note) ? resolveParticles(note) : null;
  // 숙소·교통 거점에는 장소 소개가 일정과 관련 없을 수 있어 서버가 placeNote를 생략한다.
  const label = step.placeNote?.trim();
  const description = label || (note && !story) ? placeDescription(step.place) : null;
  const intro = [description, label?.includes(' ') ? label : null].find(s => s && !CATEGORY_ONLY.test(s));
  if (intro || story) return { story, intro: intro && resolveParticles(intro), enriched: !!description };

  // 단일 업종은 설명 문단으로 반복하지 않는다. 분류 자체가 활동인 경우만 시간과 묶는다.
  const category = [label, note].find(s => s && CATEGORY_ONLY.test(s));
  const start = toMinutes(step.startTime);
  const end = toMinutes(step.endTime);
  const duration = start != null && end != null && end > start ? formatDuration(end - start) : null;
  const activity = category && activityFor(category, start);
  return { story, intro: activity && duration ? activity + ' · ' + duration : null, classification: !category ? label : null, enriched: false };
}
