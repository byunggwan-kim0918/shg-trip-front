import { Suspense } from 'react';
import Link from 'next/link';
import { ArrowDownRight } from 'lucide-react';
import AuthNavLink from '@/components/trips/AuthNavLink';
import ThemeToggle from '@/components/common/ThemeToggle';
import { ROUTES } from '@/lib/routes';
import Logo from '@/components/common/Logo';
import { LandingFooter, LandingHelp, LandingInvitation } from '@/components/landing/LandingFooter';
import WithdrawnNotice from '@/components/auth/WithdrawnNotice';
import JsonLd from '@/components/trips/JsonLd';
import PhotoIntro from '@/components/landing/PhotoIntro';
import ChatStory from '@/components/landing/ChatStory';
import { CourseExplorer, TravelStories } from '@/components/landing/TravelStories';
import { getLandingCourses } from '@/components/landing/landingCourses';
import { getAllTrips } from '@/lib/trips/content';
import styles from '@/components/landing/landing.module.css';

const WEBSITE_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'SHG trip',
  alternateName: ['SHG 트립', 'myshgtrip'],
  url: `${process.env.NEXT_PUBLIC_APP_URL || 'https://myshgtrip.com'}/`,
};

export default function Home() {
  const courses = getLandingCourses(getAllTrips());
  return (
    <div id="top" className="min-h-[100dvh] bg-surface">
      <JsonLd data={WEBSITE_JSON_LD} />
      <a href="#chat" className={styles.skip}>대화 예시로 건너뛰기</a>
      <header className={styles.mast}>
        <Link href="/" className={styles.brand}><Logo size={32} /><span>SHG trip</span></Link>
        <nav aria-label="메인 메뉴">
          <a href="#chat">대화 보기</a>
          <a href={courses.length ? '#courses' : '/trips'}>여행 코스 <ArrowDownRight size={16} aria-hidden /></a>
          <Link href={ROUTES.newTrip} prefetch={false} className={styles.textLink}>여행 시작</Link>
          <AuthNavLink className="font-medium" />
          <ThemeToggle className={styles.mastTheme} />
        </nav>
      </header>
      <div className={styles.mastNotice}><Suspense fallback={null}><WithdrawnNotice /></Suspense></div>
      <main>
        <PhotoIntro />
        <ChatStory />
        <TravelStories courses={courses} />
        <CourseExplorer courses={courses} />
        <LandingInvitation />
        <LandingHelp />
      </main>
      <LandingFooter />
    </div>
  );
}
