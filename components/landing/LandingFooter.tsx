import Link from 'next/link';
import { ArrowUp, ArrowUpRight, Plus } from 'lucide-react';
import SentenceStart from '@/components/trips/SentenceStart';
import { SENTENCE_PLACEHOLDER } from '@/lib/constants/newTrip';
import ThemeToggle from '@/components/common/ThemeToggle';
import { ROUTES } from '@/lib/routes';
import TripMascot from '@/components/common/TripMascot';
import styles from './landing.module.css';

const QUESTIONS = [
  {
    question: '로그인 없이 만든 일정은 어디서 보나요?',
    answer: <>일정을 만들 때 쓴 브라우저에서 <Link href={ROUTES.trips} prefetch={false}>내 여행</Link>을 열어 보세요. 쿠키를 지우거나 다른 기기로 접속하면 비회원 일정은 보이지 않아요.</>,
  },
  {
    question: '예매한 기차 시간은 어디에 적나요?',
    answer: '여행 날짜와 함께 “일요일 저녁 6시에 부산역에서 기차 타요”처럼 적어 주세요. 대화가 끝났다면 여행 메모의 ‘그 밖에’ 칸에 적고 ‘추가’를 누르세요.',
  },
  {
    question: '확정한 일정도 순서를 바꿀 수 있나요?',
    answer: '‘일정 편집’을 누르면 장소를 끌어서 순서를 바꾸거나 다른 날로 옮길 수 있어요. 편집 버튼이 보이지 않으면 더보기(…)를 열어 보세요. 숙소와 공항은 옮길 수 없어요.',
  },
  {
    question: '지도에 점선으로 표시된 구간은 뭔가요?',
    answer: '실제 경로를 확인하지 못한 구간이에요. 이동 시간은 예상치예요. 버스나 기차를 탈 때는 운행 시간표를 따로 확인해 주세요.',
  },
  {
    question: '예상 비용에 왜 ‘이상’이 붙나요?',
    answer: '가격을 확인한 항목만 더한 금액이에요. 입장료나 교통비가 빠져 있으면 실제로 드는 돈은 더 많을 수 있어요.',
  },
  {
    question: '친구도 제 일정을 수정할 수 있나요?',
    answer: '친구는 일정과 지도만 볼 수 있어요. 일정을 수정하고 저장하면 처음 보낸 링크에서 바뀐 내용을 볼 수 있어요.',
  },
];

const middle = Math.ceil(QUESTIONS.length / 2);
const questionColumns = [QUESTIONS.slice(0, middle), QUESTIONS.slice(middle)];

function HelpMap() {
  return (
    <svg className={styles.helpMap} viewBox="0 0 176 138" aria-hidden="true"
      fill="none" stroke="var(--print-ink)" strokeWidth="3.4" strokeLinejoin="round" strokeLinecap="round">
      <g transform="rotate(-6 88 84)">
        <path fill="var(--print-paper)" d="M22 55 63 44l45 14 39-10 17 68-53 13-54-18-47 10z" />
        <path fill="var(--print-sky)" stroke="none" d="M23 57 61 46 59 74 15 99zM61 84l47 12 48-26 6 44-50 13-53-17z" />
        <path d="m63 45-6 66m51-53 3 71" />
        <path strokeWidth="2.8" strokeDasharray="3 6" d="M35 95c14-26 34-35 46-17s29 34 48 5" />
        <circle cx="35" cy="95" r="6" fill="var(--logo-dot)" />
      </g>
      <g className={styles.helpPin}>
        <path fill="var(--print-navy)" d="M119 82c-5-6-31-29-31-46a31 31 0 0 1 62 0c0 17-26 40-31 46z" />
        <path stroke="var(--print-paper)" strokeWidth="5" d="M110 30c0-11 18-12 18-1 0 8-9 7-9 14" />
        <circle cx="119" cy="53" r="3" stroke="none" fill="var(--print-paper)" />
      </g>
    </svg>
  );
}

export function LandingInvitation() {
  return (
    <div id="plan-trip" className={`${styles.frame} ${styles.signoff}`}>
      <Link href={ROUTES.newTrip} prefetch={false}>
        <TripMascot facing="right" />
        <span>우리도 슬슬 떠날까요?<span className="sr-only"> 여행 일정 짜기</span> <ArrowUpRight aria-hidden /></span>
      </Link>
      <details className="w-full max-w-lg text-center">
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm text-muted underline underline-offset-4 hover:text-foreground">
          한 문장으로 시작하기
        </summary>
        <SentenceStart placeholder={SENTENCE_PLACEHOLDER} showExamples />
      </details>
    </div>
  );
}

export function LandingHelp() {
  return (
    <section id="faq" className={`${styles.frame} ${styles.faq}`} aria-labelledby="home-faq">
      <div className={styles.helpHead}>
        <h2 id="home-faq">자주 묻는 질문</h2>
        <HelpMap />
      </div>
      <div className={styles.questions}>
        {questionColumns.map(column => (
          <div key={column[0].question}>
            {column.map(({ question, answer }) => (
              <details key={question} name="landing-faq">
                <summary>{question}<Plus size={18} strokeWidth={1.7} aria-hidden /></summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

export function LandingFooter() {
  return (
    <footer className={styles.frame}>
      <div className={styles.legal}>
        <small>© SHG trip</small>
        <nav aria-label="서비스 정보">
          <Link href={ROUTES.trips} prefetch={false}>내 여행</Link>
          <Link href="/terms" prefetch={false}>이용약관</Link>
          <Link href="/privacy" prefetch={false}>개인정보처리방침</Link>
        </nav>
        <ThemeToggle />
        <a href="#top" aria-label="맨 위로"><ArrowUp size={18} aria-hidden /></a>
      </div>
    </footer>
  );
}
