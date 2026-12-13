import type { TripChat, TripChatQuestion } from '@/lib/types/tripChat';

const CITY_TITLE = '다음엔 어디로 갈까요?';
const NOTE_LABEL = '추가 메모';
export const NOTE_PLACEHOLDER = '예산, 기차 시간, 못 먹는 음식 등';

export function withMemoLabels(chat: TripChat | null) {
  if (!chat?.summary.rows.some(row => row.slot === 'EXTRAS')) return chat;
  const rows = chat.summary.rows.map(row => row.slot === 'EXTRAS' ? { ...row, label: NOTE_LABEL } : row);
  return { ...chat, summary: { ...chat.summary, rows } };
}

// 메인에서 이어지는 질문을 유지한다. 서버가 돌려주는 직전 문답과 대화 기록에도 같은 제목을 쓴다.
export function conversationTitle(title: string) {
  if (title === '더 알려주고 싶은 게 있어요') return NOTE_LABEL;
  return (title === '어디로 떠나볼까요?' || title === '어디로 가세요?') ? CITY_TITLE : title;
}

export function displayQuestion(question: TripChatQuestion | null, hasNotes: boolean) {
  if (question?.kind === 'EDIT' && question.slot === 'EXTRAS') {
    return { ...question, title: `${NOTE_LABEL} 수정`, description: null, placeholder: NOTE_PLACEHOLDER };
  }
  if (question?.kind !== 'BASE') return question;
  // 지원하지 않는 여행지에 대한 안내도 CITY의 lead로 온다.
  if (question.slot === 'CITY') return { ...question, title: CITY_TITLE, description: null };
  if (!hasNotes) return question;

  // 정한 내용이 옆에 있을 때는 같은 답을 되풀이하는 반응을 생략한다.
  return { ...question, lead: null, description: question.slot === 'ANCHORS' ? question.description : null };
}
