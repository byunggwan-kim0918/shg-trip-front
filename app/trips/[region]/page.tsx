import type { Metadata } from 'next';
import { regionalShareImage } from '@/lib/sharePreview';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronRight, Car, Leaf } from 'lucide-react';
import PublicHeader, { PublicFooter } from '@/components/trips/PublicHeader';
import JsonLd from '@/components/trips/JsonLd';
import SentenceStart from '@/components/trips/SentenceStart';
import { getAllTrips, getTripsByRegion, periodLabel, tripStats, SITE_URL, TRANSPORT_LABEL } from '@/lib/trips/content';
import { REGIONS, getRegion } from '@/lib/trips/regions';

export const dynamicParams = false;

/** 코스가 하나도 없는 지역은 얇은 페이지라 만들지 않는다. */
export function generateStaticParams() {
  const withTrips = new Set(getAllTrips().map((t) => t.region));
  return REGIONS.filter((r) => withTrips.has(r.slug)).map((r) => ({ region: r.slug }));
}

type Params = Promise<{ region: string }>;

const cityGuides: Record<string, { title: string; description: string; heading: string; intro: string; tips: { slug: string; label: string; detail: string }[]; placeholder: string }> = {
  seoul: {
    title: '서울 1박 2일 여행 코스 추천 | 고궁·야경·맛집 일정 - SHG trip',
    description: '서울 1박 2일 여행을 계획하고 있나요? 고궁과 한옥 산책, 남산·한강 야경 코스를 비교하고 2박 3일 시장·맛집 일정도 살펴보세요.',
    heading: '서울 여행 일정 고르기',
    intro: '서울에서 1박 2일을 보낸다면 종로의 고궁과 한옥을 걷거나, 남산과 한강의 야경을 중심으로 일정을 골라보세요.',
    tips: [
      { slug: '1night-2days-palace-walk', label: '1박 2일 고궁·한옥 산책', detail: '경복궁과 북촌 일대를 걷고 싶은 분께' },
      { slug: '1night-2days-nightview', label: '1박 2일 남산·한강 야경', detail: '서울 야경을 즐기고 싶은 분께' },
      { slug: '2nights-3days-food-market', label: '2박 3일 시장·맛집', detail: '시장 먹거리와 도심 명소를 함께 둘러보고 싶은 분께' },
    ],
    placeholder: '서울 1박 2일 고궁과 맛집 위주로',
  },
  busan: {
    title: '부산 1박 2일 여행 코스 추천 | 바다·야경·맛집 일정 - SHG trip',
    description: '부산 1박 2일 여행 코스를 찾고 있나요? 남포동 원도심 산책과 해운대 바다 여행을 비교하고, 2박 3일 가족·먹거리 일정도 살펴보세요.',
    heading: '부산 여행 일정 고르기',
    intro: '부산에서 1박 2일을 보낸다면 원도심과 전망대, 또는 해운대의 바다와 야경을 중심으로 일정을 골라보세요.',
    tips: [
      { slug: '1night-2days-oldtown', label: '1박 2일 원도심 산책', detail: '남포동과 전망대를 둘러보고 싶은 분께' },
      { slug: '1night-2days-romance', label: '1박 2일 바다·야경', detail: '해운대와 바다 풍경을 즐기고 싶은 분께' },
      { slug: '2nights-3days-family', label: '2박 3일 가족 여행', detail: '아이와 해변 체험을 즐기고 싶은 분께' },
      { slug: '2nights-3days-food', label: '2박 3일 시장·맛집', detail: '돼지국밥과 시장 먹거리를 찾는 분께' },
    ],
    placeholder: '부산 1박 2일 바다와 맛집 위주로',
  },
};

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { region } = await params;
  const info = getRegion(region);
  if (!info) return {};
  const periods = [...new Set(getTripsByRegion(region).map((t) => periodLabel(t.nights)))].join('·');
  const guide = cityGuides[region];
  const title = guide?.title ?? `${info.name} 여행 코스 추천 | ${periods} 일정 모음 - SHG trip`;
  const description = guide?.description ?? `${info.name} ${periods} 추천 코스를 기간과 테마별로 모았습니다. 권역별 동선, 이동 수단, 계절 팁까지 한 번에 확인하세요.`;
  const url = `${SITE_URL}/trips/${region}`;
  const shareTitle = `${info.name} 여행 코스 추천`;
  const images = [regionalShareImage(region)];
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title: shareTitle, description, url, type: 'website', siteName: 'SHG trip', locale: 'ko_KR', images },
    twitter: { card: 'summary_large_image', title: shareTitle, description, images },
  };
}

export default async function RegionPage({ params }: { params: Params }) {
  const { region } = await params;
  const info = getRegion(region);
  const trips = getTripsByRegion(region);
  if (!info || trips.length === 0) notFound();
  const guide = cityGuides[region];

  const neighbors = info.neighbors.map(getRegion).filter((r) => r != null);
  const url = `${SITE_URL}/trips/${region}`;
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: '여행 코스', item: `${SITE_URL}/trips` },
        { '@type': 'ListItem', position: 2, name: `${info.name} 여행 코스`, item: url },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: `${info.name} 여행 코스 추천`,
      url,
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: trips.map((t, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          url: `${SITE_URL}/trips/${region}/${t.slug}`,
          name: t.title,
        })),
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: info.faq.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    },
  ];

  return (
    <div className="min-h-[100dvh] bg-surface">
      <JsonLd data={jsonLd} />
      <PublicHeader />

      <main className="mx-auto max-w-5xl px-5 pt-6 sm:px-8 sm:pt-10">
        <nav aria-label="breadcrumb" className="flex items-center gap-1 text-xs font-semibold text-muted">
          <Link href="/trips" className="hover:text-foreground">여행 코스</Link>
          <ChevronRight size={12} aria-hidden="true" />
          <span className="text-muted-2">{info.name}</span>
        </nav>

        <h1 className="mt-3 text-[30px] font-extrabold leading-tight tracking-[-0.03em] text-foreground sm:text-[40px]">
          {info.name} 여행 코스 추천
        </h1>
        <p className="mt-4 max-w-[65ch] text-[15px] leading-relaxed text-text-2">{info.intro}</p>

        {guide && (
          <section className="mt-8 max-w-[70ch]" aria-labelledby="itinerary-guide">
            <h2 id="itinerary-guide" className="text-[20px] font-extrabold tracking-[-0.02em] text-foreground">{guide.heading}</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-text-2">{guide.intro}</p>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-[14px] leading-relaxed text-text-2">
              {guide.tips.map((tip) => (
                <li key={tip.slug}>
                  <Link prefetch={false} href={`/trips/${region}/${tip.slug}`} className="font-bold text-accent-weak-fg underline underline-offset-4">{tip.label}</Link>
                  {' · '}{tip.detail}
                </li>
              ))}
            </ul>
            <a href="#create-trip" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-accent-soft px-4 text-sm font-bold text-accent-weak-fg hover:underline hover:underline-offset-4">내 취향에 맞는 {info.name} 일정 만들기</a>
          </section>
        )}

        <section className="mt-10">
          <h2 className="text-[20px] font-extrabold tracking-[-0.02em] text-foreground">기간·테마별 코스</h2>
          <ul className={`mt-4 grid gap-3 sm:grid-cols-2 ${trips.length === 4 ? '' : 'lg:grid-cols-3'}`}>
            {trips.map((t) => {
              const { totalKm, stopCount, hasUnknownLeg, needsReview } = tripStats(t);
              return (
                <li key={t.slug}>
                  <Link
                    prefetch={false}
                    href={`/trips/${region}/${t.slug}`}
                    className="flex h-full flex-col rounded-2xl border border-card-border bg-card-bg p-5 transition-colors hover:bg-surface-hover"
                  >
                    <span className="text-xs font-bold text-accent-weak-fg">
                      {periodLabel(t.nights)} · {t.themeLabel}
                    </span>
                    <span className="mt-1.5 text-[16px] font-extrabold leading-snug tracking-[-0.02em] text-foreground">
                      {t.title}
                    </span>
                    <span className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-text-2">{t.summary}</span>
                    <span className="mt-auto pt-3 text-[12px] font-semibold text-muted">
                      {TRANSPORT_LABEL[t.transport]} · {stopCount}곳 · {hasUnknownLeg || needsReview ? '거리 미확인' : `${totalKm}km`}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="mt-12">
          <h2 className="text-[20px] font-extrabold tracking-[-0.02em] text-foreground">{info.name} 권역 한눈에 보기</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {info.areas.map((a) => (
              <li key={a.name} className="rounded-xl border border-card-border bg-card-bg p-4">
                <h3 className="text-[15px] font-extrabold text-foreground">{a.name}</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-text-2">{a.desc}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-12 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-card-border bg-card-bg p-5">
            <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-foreground">
              <Car size={15} aria-hidden="true" /> 이동 수단
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-text-2">{info.transportNote}</p>
          </div>
          <div className="rounded-2xl border border-card-border bg-card-bg p-5">
            <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-foreground">
              <Leaf size={15} aria-hidden="true" /> 계절 팁
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-text-2">{info.seasonNote}</p>
          </div>
        </section>

        <section id="create-trip" className="mt-12 rounded-2xl bg-accent-soft p-6">
          <h2 className="text-[18px] font-extrabold tracking-[-0.02em] text-foreground">원하는 코스가 없나요?</h2>
          <p className="mt-1.5 text-[14px] text-text-2">여행 날짜와 가고 싶은 곳을 적어 {info.name} 일정을 만들어 보세요.</p>
          <div className="mt-4 max-w-[560px]">
            <SentenceStart placeholder={guide?.placeholder ?? `${info.name} 2박 3일 맛집 위주로`} />
          </div>
        </section>

        <section className="mt-12">
          <h2 className="text-[20px] font-extrabold tracking-[-0.02em] text-foreground">자주 묻는 질문</h2>
          <div className="mt-4 divide-y divide-divider rounded-2xl border border-card-border bg-card-bg">
            {info.faq.map((f) => (
              <div key={f.q} className="p-5">
                <h3 className="text-[15px] font-bold text-foreground">{f.q}</h3>
                <p className="mt-1.5 text-[14px] leading-relaxed text-text-2">{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        {neighbors.length > 0 && (
          <section className="mt-12">
            <h2 className="text-[20px] font-extrabold tracking-[-0.02em] text-foreground">함께 보면 좋은 지역</h2>
            <div className="mt-4 flex flex-wrap gap-2">
              {neighbors.map((n) => (
                <Link
                  key={n.slug}
                  prefetch={false}
                  href={`/trips/${n.slug}`}
                  className="rounded-full border border-card-border bg-card-bg px-4 py-2 text-sm font-bold text-foreground transition-colors hover:bg-surface-hover"
                >
                  {n.name} 여행 코스
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>

      <PublicFooter />
    </div>
  );
}
