'use client';

import { useRef } from 'react';
import { rememberPhoto } from '@/components/trip-chat/photoMotion';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowDown, ArrowUpRight } from 'lucide-react';
import { ROUTES } from '@/lib/routes';
import useScrollScene from './useScrollScene';
import styles from './landing.module.css';

const PHOTO_STOPS = [0.24, 0.51, 0.81] as const;
const PHOTOS = [
  { file: 'ride', alt: '기차 창밖으로 지나가는 들판', caption: '창가에 앉길 잘했다.', time: '10:30', stop: '기차 도착' },
  { file: 'coast', alt: '파도가 밀려오는 해안 산책로', caption: '바다 보러 한 정거장 더.', time: '11:40', stop: '해변 산책' },
  { file: 'street', alt: '비 그친 저녁, 불이 켜진 골목', caption: '비 그쳤다. 밥 먹으러 가자.', time: '18:30', stop: '저녁 식사' },
];

function PhotoTrail() {
  return (
    <svg className={styles.trail} aria-hidden="true" viewBox="0 0 1440 470" preserveAspectRatio="none" fill="none">
      <path d="M-22 322 C100 326 238 190 184 160 C121 125 107 335 336 256 S520 106 708 213 S1018 399 1158 259 C1246 171 1347 170 1470 195"
        stroke="currentColor" vectorEffect="non-scaling-stroke" />
      <circle cx="184" cy="160" r="5" fill="currentColor" />
    </svg>
  );
}

export default function PhotoIntro() {
  const photoRef = useRef<HTMLSpanElement>(null);
  const titleRef = useRef<HTMLSpanElement>(null);
  const { sectionRef, pinRef, scene } = useScrollScene(PHOTO_STOPS);
  return (
    <section ref={sectionRef} className={styles.album} aria-labelledby="home-title">
      <div ref={pinRef} className={styles.albumPin} data-scene={scene}>
        <PhotoTrail />
        <div className={styles.deck}>
          {PHOTOS.map(({ file, alt, caption, time }, index) => (
            <figure key={file} className={styles.print} data-print={index} data-front={scene === index}>
              <Image src={`/landing/${file}.jpg`} alt={alt} width={768} height={960}
                loading={index === 0 ? 'eager' : undefined} fetchPriority={index === 0 ? 'high' : 'auto'} unoptimized />
              <figcaption><span>{caption}</span><time>{time}</time></figcaption>
            </figure>
          ))}
        </div>
        <h1 id="home-title" className={styles.invite}>
          <Link href={ROUTES.newTrip} onNavigate={() => {
            rememberPhoto('invitation', titleRef.current);
            rememberPhoto('street', photoRef.current, 8);
          }}>
            <span ref={titleRef}>다음엔 어디로 갈까요?<span className="sr-only"> 새 여행 시작</span></span>
            <span ref={photoRef} className={styles.stamp}>
              <Image src={`/landing/${PHOTOS[PHOTOS.length - 1].file}.jpg`} alt="" width={768} height={960} unoptimized />
              <ArrowUpRight aria-hidden size={20} />
            </span>
          </Link>
        </h1>
        <ol className={styles.photoStops} aria-hidden>
          {PHOTOS.map(({ time, stop }, index) => (
            <li key={time} data-current={index === scene}><time>{time}</time>{stop}</li>
          ))}
        </ol>
        <p className={styles.scrollHint}><ArrowDown aria-hidden size={16} /> 스크롤</p>
      </div>
    </section>
  );
}
