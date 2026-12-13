import Image from 'next/image';
import { useEffect, useState } from 'react';
import { BookOpen, ChevronDown, MapPin } from 'lucide-react';
import Journey from './journey/Journey';
import ConfirmedTripNotes, { type TripNote } from '@/components/trip-chat/ConfirmedTripNotes';
import { destinationPhoto } from '@/components/trip-chat/travelIdeas';
import { displayName } from '@/lib/utils/placeName';
import styles from './generationScene.module.css';

export const stages = {
  CONNECTING: '일정 만들기를 시작해요.',
  ENRICHING: '여행 메모를 읽고 있어요.',
  SEARCHING: '가볼 만한 곳을 찾고 있어요.',
  FALLBACK: '다른 곳도 찾아보고 있어요.',
  GENERATING: '여행 코스를 짜고 있어요.',
  SYNCING: '장소 정보를 확인하고 있어요.',
  SELECTING: '여행 코스를 짜고 있어요.',
  OPTIMIZING: '이동 시간을 계산하고 있어요.',
  TRANSFER_WAITING: '갈아탈 수 있는 교통편을 찾고 있어요.',
  TRANSFER_DEFERRED: '교통편 조회가 평소보다 오래 걸려요.',
  VALIDATING: '방문 시간과 순서를 확인하고 있어요.',
  SAVING: '내 여행에 저장하고 있어요.',
  COMPLETE: '저장한 일정을 열고 있어요.',
} as const;

export type GenerationStage = keyof typeof stages;

export interface StreamStep {
  name: string;
  nameKo?: string | null;
  startTime: string | null;
  category: string | null;
}

type Days = Record<number, StreamStep[]>;

function TravelPhoto({ city, company }: { city: string; company?: string }) {
  const [failed, setFailed] = useState(false);
  const photo = destinationPhoto(city.trim()) ?? '/landing/ride.jpg';
  return (
    <div className={styles.picture}>
      <svg className={styles.trail} viewBox="0 0 560 220" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <path d="M4 152c76 1 83-62 54-61-38 1-15 84 88 52l204-49c72 2 135-28 194-20" />
        <circle cx="5" cy="152" r="4.5" fill="currentColor" stroke="none" />
      </svg>
      {!failed && (
        <div className={styles.print}>
          <div className={styles.photo}>
            <Image key={photo} src={photo} alt="" fill loading="eager" unoptimized onError={() => setFailed(true)} />
          </div>
          {company && <span className={styles.caption}>{company}</span>}
        </div>
      )}
      {failed && company && <span>{company}</span>}
    </div>
  );
}

interface Props {
  jobId: string;
  progress: number;
  countries: Record<string, string>;
  notes: TripNote[];
  stage: GenerationStage;
  reconnecting: boolean;
  streamedDays: Days;
}

export default function GenerationScene({ jobId, progress, countries, notes, stage, reconnecting, streamedDays }: Props) {
  const value = (slot: TripNote['slot'], label: string) =>
    notes.find(n => n.slot ? n.slot === slot : n.label === label)?.value.trim();
  const city = value('CITY', '여행지')?.split(' (')[0] ?? '';
  const dates = value('DATES', '날짜');
  const company = value('COMPANY', '동행');
  const caption = company && company.length < 13 ? company : undefined;
  const country = countries[city] ?? countries[city.replace(/(광역시|특별시|시|도)$/, '')];
  const hasDays = Object.keys(streamedDays).length > 0;
  const [showDays, setShowDays] = useState(false);
  useEffect(() => {
    if (!hasDays) return;
    // 보통 저장 직후 완료 이벤트가 곧바로 온다. 여전히 대기 중일 때만 목록을 그린다.
    const timer = setTimeout(() => setShowDays(true), 500);
    return () => clearTimeout(timer);
  }, [hasDays]);
  return (
    <>
      <div className={styles.page}>
        <div className={styles.spread}>
          <TravelPhoto key={city} city={city} company={caption} />
          <section className={styles.story} aria-label="지금까지 정한 내용">
            <h1>
              {city && <><span className={styles.city}>{city}
                {city.length <= 8 && <svg viewBox="0 0 140 13" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M3 10C26 2 89 1 136 5 99 5 74 8 58 11" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" fill="none" />
                </svg>}
              </span>{' '}</>}
              여행{!city && ' 일정'}
            </h1>
            {dates && <p className={styles.date}>{dates}</p>}
            <div role="status" aria-atomic="true">
              <p className={styles.status}>
                <span key={reconnecting ? 'offline' : stage}>
                  {reconnecting ? '연결이 끊겨서 다시 접속하고 있어요.' : stages[stage]}
                </span>
              </p>
              {!reconnecting && progress > 0 && <span className="sr-only">{progress}%</span>}
            </div>
            {!!notes.length && (
              <details className={styles.notes}>
                <summary><BookOpen size={17} aria-hidden />여행 메모<ChevronDown size={16} aria-hidden /></summary>
                <ConfirmedTripNotes notes={notes} />
              </details>
            )}
          </section>
        </div>
        <Journey key={jobId} jobId={jobId} city={city} country={country} progress={progress}
          arriving={!reconnecting && (stage === 'SAVING' || stage === 'COMPLETE')} />
      </div>
      {showDays && <ReceivedItinerary streamedDays={streamedDays} />}
    </>
  );
}

export function ReceivedItinerary({ streamedDays }: { streamedDays: Days }) {
  const days = Object.entries(streamedDays).filter(([, steps]) => steps.length > 0);
  if (!days.length) return null;
  return (
    <section className={styles.days} aria-label="받은 날짜별 일정">
      {days.map(([day, stops]) => (
        <section key={day}>
          <h2>{day}일차</h2>
          <ol>
            {stops.map((step, index) => (
              <li key={index}>
                {step.startTime
                  ? <time>{step.startTime.slice(0, 5)}</time>
                  : <MapPin aria-hidden size={15} />}
                <span>{displayName(step)}</span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </section>
  );
}
