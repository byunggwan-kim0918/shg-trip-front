'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import type { LandingCourse, LandingStop } from './landingCourses';
import styles from './landing.module.css';

const TRANSPORT: Record<NonNullable<LandingStop['move']>['mode'], string> = {
  CAR: '차량', WALK: '도보', BUS: '버스', SUBWAY: '지하철', TRAIN: '기차', TAXI: '택시',
};

export function TravelStories({ courses }: { courses: LandingCourse[] }) {
  const [index, setIndex] = useState(0);
  const course = courses[index];
  if (!course) return null;
  const stops = course.days[0].stops;
  const heroStop = course.highlights.at(-1);
  const photoTime = heroStop ? stops[heroStop.stop].start : null;
  const advance = (direction: number) => setIndex((current) => (current + direction + courses.length) % courses.length);

  return (
    <section id="stories" className={`${styles.frame} ${styles.stories}`} aria-label="다른 여행 사례">
      {courses.length > 1 && (
        <div className={styles.storyControls} aria-label="여행 사례 이동" role="group">
          <span aria-live="polite">{course.city} <span className={styles.counter}>{index + 1} / {courses.length}</span></span>
          <button type="button" aria-label="이전 여행 사례" onClick={() => advance(-1)}><ArrowLeft aria-hidden size={20} /></button>
          <button type="button" aria-label="다음 여행 사례" onClick={() => advance(1)}><ArrowRight aria-hidden size={20} /></button>
        </div>
      )}
      <div className={styles.storyGrid} key={course.href}>
        <blockquote>
          “{course.note.start}<em>
            {course.note.emphasis}
            <svg viewBox="0 0 120 14" preserveAspectRatio="none" aria-hidden="true">
              <path d="M2 11Q33 0 116 6Q82 6 49 12" pathLength="1" />
            </svg>
          </em>{course.note.end}”
        </blockquote>
        <figure className={styles.postcard}>
          <Image src={course.photo.src} alt={course.photo.alt} width={course.photo.width} height={course.photo.height} unoptimized />
          <figcaption>{course.photo.caption}{photoTime && <time>{photoTime}</time>}</figcaption>
        </figure>
        <ol className={styles.storyStops} aria-label={`${course.city} 첫날 주요 일정`}>
          {course.highlights.map(({ stop, label, detail }) => (
            <li key={stop} data-featured={stop === heroStop?.stop}><time>{stops[stop].start}</time><b>{label}</b><span>{detail}</span></li>
          ))}
        </ol>
        <div className={styles.storyCaption}>
          <p>{course.city} 첫날</p>
          <h2>{course.headline}</h2>
          <Link href={course.href} className={styles.textLink}>하루 일정 보기 <ArrowDownRight size={17} aria-hidden /></Link>
        </div>
      </div>
    </section>
  );
}

export function CourseExplorer({ courses }: { courses: LandingCourse[] }) {
  const [city, setCity] = useState(0);
  const [day, setDay] = useState(0);
  const course = courses[city];
  if (!course) return null;
  const { stops, title } = course.days[day];
  const cost = stops.reduce((total, stop) => total + (stop.cost ?? 0), 0);
  const hasCost = stops.some(({ cost }) => cost !== null);

  return (
    <section id="courses" className={`${styles.frame} ${styles.courses}`} aria-labelledby="courses-title">
      <header>
        <h2 id="courses-title">도시별 여행 코스</h2>
        <Link href="/trips" className={styles.textLink}>전체 코스 <ArrowUpRight size={17} aria-hidden /></Link>
      </header>
      <div className={styles.courseGrid}>
        <div>
          <div className={styles.cityTabs} role="group" aria-label="도시 선택">
            {courses.map((item, index) => (
              <button key={item.href} type="button" aria-pressed={city === index} onClick={() => { setCity(index); setDay(0); }}>{item.city}</button>
            ))}
          </div>
          <Image className={styles.coursePhoto} src={course.photo.src} alt={course.photo.alt}
            width={course.photo.width} height={course.photo.height} unoptimized />
          <p className={styles.coursePeriod}>{course.city} · {course.days.length - 1}박 {course.days.length}일</p>
          <h3>{title}</h3>
          <Link href={course.href} className={styles.textLink}>{course.city} 전체 일정 보기 <ArrowUpRight size={17} aria-hidden /></Link>
        </div>
        <div>
          <div className={styles.dayHeader}>
            <div role="group" aria-label="날짜 선택" className={styles.dayTabs}>
              {course.days.map((item, index) => (
                <button key={item.title} type="button" aria-pressed={day === index} onClick={() => setDay(index)}>{index + 1}일차</button>
              ))}
            </div>
            <span>{stops.length}곳</span>
          </div>
          <ol className={styles.courseTimeline} aria-label={`${course.city} ${day + 1}일차 일정`}>
            {stops.map(({ name, start, move }) => (
              <li key={`${start}-${name}`}>
                <time>{start}</time><b>{name}</b>
                {move && <span><span className="sr-only">이전 장소에서 </span>{TRANSPORT[move.mode]} 약 {move.minutes}분</span>}
              </li>
            ))}
          </ol>
          {hasCost && <p className={styles.fee}><span>방문지 예상 비용 · {course.partySize}명</span><b>{cost.toLocaleString('ko-KR')}원</b></p>}
        </div>
      </div>
    </section>
  );
}
