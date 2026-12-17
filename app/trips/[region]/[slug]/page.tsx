import type { Metadata } from 'next';
import { regionalShareImage } from '@/lib/sharePreview';
import Link from 'next/link';
import { ROUTES } from '@/lib/routes';
import { notFound } from 'next/navigation';
import { CalendarDays, Car, ChevronRight, MapPin, Route, Wallet, BedDouble, Lightbulb } from 'lucide-react';
import { displayName, originalName } from '@/lib/utils/placeName';
import PublicHeader, { PublicFooter } from '@/components/trips/PublicHeader';
import JsonLd from '@/components/trips/JsonLd';
import TripMap from '@/components/trips/TripMap';
import StartTripButton from '@/components/trips/StartTripButton';
import {
  getAllTrips,
  getTripDetail,
  getTripsByRegion,
  periodLabel,
  tripStats,
  tripPrice,
  SITE_URL,
  TRANSPORT_LABEL,
} from '@/lib/trips/content';
import { getRegion } from '@/lib/trips/regions';
import type { CuratedStop, CuratedTrip } from '@/lib/trips/types';
import type { TransportType } from '@/lib/types/itinerary';
import TransitInfo from '@/components/itinerary/result/TransitInfo';
import { getCategoryIcon } from '@/lib/constants/placeIcons';
import { getDayColor } from '@/lib/constants/dayColors';

export const dynamicParams = false;

export function generateStaticParams() {
  return getAllTrips().map((t) => ({ region: t.region, slug: t.slug }));
}

type Params = Promise<{ region: string; slug: string }>;

function describe(trip: CuratedTrip, regionName: string): string {
  const { totalKm, hasUnknownLeg, needsReview } = tripStats(trip);
  const firstStops = trip.days.map((d) => `${d.day}일차 ${d.stops.filter((s) => s.kind !== '숙소').slice(0, 2).map(displayName).join('·')}`);
  return `${regionName} ${periodLabel(trip.nights)} ${trip.themeLabel} 일정. ${firstStops.join(', ')}. ${hasUnknownLeg || needsReview ? '' : `총 이동 ${totalKm}km, `}시간·동선·예상 비용까지 하루별로 정리했습니다.`;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { region, slug } = await params;
  const trip = getTripDetail(region, slug);
  const info = getRegion(region);
  if (!trip || !info) return {};
  const title = `${trip.title} | 하루별 동선·시간·예산 - SHG trip`;
  const description = describe(trip, info.name);
  const url = `${SITE_URL}/trips/${region}/${slug}`;
  const images = [regionalShareImage(region)];
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title: trip.title, description, url, type: 'article', siteName: 'SHG trip', locale: 'ko_KR', images },
    twitter: { card: 'summary_large_image', title: trip.title, description, images },
  };
}

/** 생성기는 대중교통 일정의 짧은 구간도 CAR로 남겨 택시로 보여 준다. */
function legMode(stop: CuratedStop, transport: CuratedTrip['transport']): TransportType {
  const mode = stop.move?.mode ?? 'WALK';
  return mode === 'CAR' && transport !== 'car' ? 'TAXI' : mode;
}

const KIND_ICON_KEY: Record<string, string> = {
  숙소: '숙소',
  카페: '카페',
  베이커리: '카페',
  디저트: '카페',
  식당: '맛집',
  가이세키: '맛집',
  다코야키: '맛집',
  버거: '맛집',
};

function kindIcon(kind: string) {
  if (kind === '공항' || kind === '역') return getCategoryIcon('');
  return getCategoryIcon(KIND_ICON_KEY[kind] ?? '관광');
}

const httpsImage = (url: string | null) => (url ? url.replace(/^http:\/\//, 'https://') : null);

export default async function TripPage({ params }: { params: Params }) {
  const { region, slug } = await params;
  const trip = getTripDetail(region, slug);
  const info = getRegion(region);
  if (!trip || !info) notFound();

  const { stopCount, totalKm, totalCost, hasUnknownLeg, needsReview } = tripStats(trip);
  const { verification } = trip;
  const price = (amount: number | null) => tripPrice(trip, amount);
  const period = periodLabel(trip.nights);
  const siblings = getTripsByRegion(region).filter((t) => t.slug !== slug);
  const url = `${SITE_URL}/trips/${region}/${slug}`;
  const dayTrip = trip.nights === 0;
  const sentence = `${info.name} ${period} ${trip.themeLabel} ${TRANSPORT_LABEL[trip.transport]} 여행`;

  const start = dayTrip ? (
    <Link href={ROUTES.newTripFromCity(info.name)} className="inline-flex min-h-11 items-center justify-center rounded-[10px] bg-accent px-5 py-3 text-sm font-bold text-accent-fg hover:bg-accent-hover">
      {info.name} 여행 시작
    </Link>
  ) : <StartTripButton sentence={sentence} label="이 코스 조건으로 일정 만들기" />;

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: '여행 코스', item: `${SITE_URL}/trips` },
        { '@type': 'ListItem', position: 2, name: `${info.name} 여행 코스`, item: `${SITE_URL}/trips/${region}` },
        { '@type': 'ListItem', position: 3, name: trip.title, item: url },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'TouristTrip',
      name: trip.title,
      description: trip.summary,
      url,
      touristType: trip.recommendedFor,
      itinerary: {
        '@type': 'ItemList',
        itemListElement: trip.days
          .flatMap((d) => d.stops)
          .map((s, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            item: { '@type': 'TouristAttraction', name: displayName(s), alternateName: originalName(s) ?? undefined, ...(s.address ? { address: s.address } : {}) },
          })),
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: trip.title,
      dateModified: trip.reviewedAt,
      author: { '@type': 'Organization', name: 'SHG trip', url: SITE_URL },
      mainEntityOfPage: url,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: trip.faq.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    },
  ];

  return (
    <div className="min-h-[100dvh] bg-surface">
      <JsonLd data={jsonLd} />
      <PublicHeader detail />

      <main className="mx-auto max-w-3xl px-5 pt-6 sm:px-8 sm:pt-10">
        <nav aria-label="breadcrumb" className="flex flex-wrap items-center gap-1 text-xs font-semibold text-muted">
          <Link href="/trips" className="hover:text-foreground">여행 코스</Link>
          <ChevronRight size={12} aria-hidden="true" />
          <Link href={`/trips/${region}`} className="hover:text-foreground">{info.name}</Link>
          <ChevronRight size={12} aria-hidden="true" />
          <span className="text-muted-2">{period}</span>
        </nav>

        <h1 className="mt-3 break-keep text-balance text-[26px] [overflow-wrap:anywhere] font-extrabold leading-tight tracking-[-0.03em] text-foreground sm:text-[36px]">
          {trip.title}
        </h1>
        <p className="mt-4 text-[15px] leading-relaxed text-text-2">{trip.summary}</p>
        {needsReview && (
          <p className="mt-4 rounded-xl border border-card-border bg-card-bg p-4 text-sm leading-relaxed text-text-2">
            이 코스의 일부 장소와 이동 정보는 확인 중입니다. 방문 전 주소, 운영 여부와 이동 시간을 다시 확인해 주세요.
          </p>
        )}

        <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-card-border bg-card-border sm:grid-cols-4">
          {[
            { icon: CalendarDays, label: '기간', value: period },
            { icon: Car, label: '이동 수단', value: TRANSPORT_LABEL[trip.transport] },
            hasUnknownLeg || needsReview
              ? { icon: Route, label: '방문', value: `${stopCount}곳` }
              : { icon: Route, label: '총 이동', value: `${stopCount}곳 · ${totalKm}km` },
            { icon: Wallet, label: verification || hasUnknownLeg || needsReview ? `표시된 장소 비용 (${trip.partySize}인)` : `예상 비용 (${trip.partySize}인)`, value: price(totalCost) },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className="bg-card-bg px-4 py-3.5">
              <dt className="flex items-center gap-1.5 text-xs font-semibold text-muted">
                <Icon size={13} aria-hidden="true" /> {label}
              </dt>
              <dd className="mt-1 text-[15px] font-extrabold tracking-[-0.02em] text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
        {verification && (
          <p className="mt-3 text-sm leading-relaxed text-muted">
            {verification.budgetNote}{' '}<a href="#course-sources" className="underline underline-offset-4">정보 출처와 확인일</a>
          </p>
        )}

        <section className="mt-6 rounded-2xl border border-card-border bg-card-bg p-5">
          <h2 className="text-sm font-extrabold text-foreground">이런 분께 추천해요</h2>
          <ul className="mt-2.5 space-y-1.5 text-[14px] text-text-2">
            {trip.recommendedFor.map((r) => (
              <li key={r} className="flex gap-2">
                <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                {r}
              </li>
            ))}
          </ul>
          {dayTrip && <p className="mt-4 text-sm text-text-2">새 일정은 1박부터 만들 수 있어요. 여행지만 입력란에 채워 드려요.</p>}
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            {start}
            {!dayTrip && <StartTripButton sentence={`${info.name} ${period} 여행`} label="지역과 기간만 가져오기" variant="secondary" />}
          </div>
        </section>

        <section className="mt-8">
          <h2 className="sr-only">일정 지도</h2>
          <TripMap days={trip.days} country={info.country} />
          {verification && <p className="mt-2 text-xs text-muted">지도는 방문 순서를 보여줘요. 이동거리와 시간은 아래 일정에서 확인하세요.</p>}
        </section>

        {trip.days.map((d) => {
          const dayKm = Math.round(d.stops.reduce((sum, s) => sum + (s.move?.km ?? 0), 0));
          const unknownDayLeg = d.stops.slice(1).some((stop) => !stop.move);
          const times = d.stops.map((s) => ({ start: s.start, end: s.end }));
          return (
            <section key={d.day} className="mt-10">
              <h2 className="flex items-center gap-2.5 text-[20px] font-extrabold tracking-[-0.02em] text-foreground">
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-extrabold text-white"
                  style={{ background: getDayColor(d.day).bg }}
                  aria-hidden="true"
                >
                  {d.day}
                </span>
                <span>
                  {d.day}일차 · {d.title}
                </span>
              </h2>
              <p className="mt-1 pl-[38px] text-xs font-semibold text-muted">
                {d.stops.length}곳 · {!unknownDayLeg && !needsReview && `이동 ${dayKm}km · `}{times[0]?.start}–{times[times.length - 1]?.end}
              </p>

              <ol className="mt-3">
                {d.stops.map((s, i) => {
                  const Icon = kindIcon(s.kind);
                  const image = httpsImage(s.imageUrl);
                  return (
                    <li key={`${d.day}-${i}`}>
                      {s.move && (
                        <TransitInfo mode={legMode(s, trip.transport)} duration={s.move.minutes} distance={s.move.km} estimated />
                      )}
                      <article className="flex gap-3 rounded-[10px] bg-card-bg py-3 [overflow-wrap:anywhere] sm:px-3.5">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                            <time className="shrink-0 text-[13px] font-extrabold tabular-nums text-accent-weak-fg">{times[i].start}</time>
                            <Icon size={14} className="shrink-0 translate-y-[2px] text-muted" aria-hidden="true" />
                            <h3 className="min-w-0 text-[15px] font-bold text-foreground">{displayName(s)}</h3>
                            <span className="shrink-0 text-xs font-semibold text-muted-2">{s.kind}</span>
                          </div>
                          {originalName(s) && <p className="mt-1 text-sm text-muted">{originalName(s)}</p>}
                          <p className="mt-1 max-w-[560px] text-[13px] leading-[1.55] text-text-2">{s.note}</p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-2">
                            <span className="tabular-nums">{times[i].start} - {times[i].end}</span>
                            {s.priceKind === 'free' && <span>무료 관람</span>}
                            {s.cost != null && s.cost > 0 && (
                              <span className="tabular-nums">
                                {s.priceKind === 'admission' ? '입장료' : s.priceKind === 'allowance' ? '식비 예산' : '예상'}{' '}
                                <b className="font-bold text-text-2">{price(s.cost)}</b>
                              </span>
                            )}
                            {s.address && (
                              <span className="inline-flex min-w-0 max-w-full items-center gap-1">
                                <MapPin size={10} className="shrink-0" aria-hidden="true" /> {s.address}
                              </span>
                            )}
                          </div>
                        </div>
                        {image && (
                          <div className="size-14 shrink-0 sm:size-[72px] overflow-hidden rounded-[10px] bg-surface-3">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={image} alt={displayName(s)} loading="lazy" className="h-full w-full object-cover" />
                          </div>
                        )}
                      </article>
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}

        <section className="mt-12 grid gap-4 sm:grid-cols-2">
          {trip.lodgingArea && (
            <div className="rounded-2xl border border-card-border bg-card-bg p-5">
              <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-foreground">
                <BedDouble size={15} aria-hidden="true" /> 숙소 권역
              </h2>
              <p className="mt-2 text-[14px] text-text-2">{trip.lodgingArea}</p>
            </div>
          )}
          <div className="rounded-2xl border border-card-border bg-card-bg p-5">
            <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-foreground">
              <Lightbulb size={15} aria-hidden="true" /> 알아두면 좋은 점
            </h2>
            <ul className="mt-2 space-y-2 text-[14px] leading-relaxed text-text-2">
              {trip.tips.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mt-12">
          <h2 className="text-[20px] font-extrabold tracking-[-0.02em] text-foreground">자주 묻는 질문</h2>
          <div className="mt-4 divide-y divide-divider rounded-2xl border border-card-border bg-card-bg">
            {trip.faq.map((f) => (
              <div key={f.q} className="p-5">
                <h3 className="text-[15px] font-bold text-foreground">{f.q}</h3>
                <p className="mt-1.5 text-[14px] leading-relaxed text-text-2">{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        {verification && (
          <section id="course-sources" className="mt-12 scroll-mt-24 rounded-2xl border border-card-border bg-card-bg p-5">
            <h2 className="text-[18px] font-extrabold text-foreground">시간·요금·동선 확인 출처</h2>
            <p className="mt-2 text-sm text-muted">
              {trip.reviewedAt} 기준. 지도 경로의 이동시간은 예상치이며, 주차·대기·교통 상황에 따라 달라질 수 있어요.
            </p>
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm">
              {verification.sources.map(({ label, href }) => (
                <li key={href}><a href={href} className="text-accent-weak-fg underline underline-offset-4">{label}</a></li>
              ))}
            </ul>
          </section>
        )}

        {siblings.length > 0 && (
          <section className="mt-12">
            <h2 className="text-[20px] font-extrabold tracking-[-0.02em] text-foreground">{info.name}의 다른 코스</h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {siblings.map((t) => (
                <li key={t.slug}>
                  <Link
                    href={`/trips/${region}/${t.slug}`}
                    className="block rounded-xl border border-card-border bg-card-bg p-4 transition-colors hover:bg-surface-hover"
                  >
                    <span className="text-xs font-bold text-accent-weak-fg">{periodLabel(t.nights)} · {t.themeLabel}</span>
                    <span className="mt-1 block text-[15px] font-extrabold text-foreground">{t.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-12 rounded-2xl bg-accent-soft p-6 text-center">
          <h2 className="text-[18px] font-extrabold tracking-[-0.02em] text-foreground">{dayTrip ? '1박 이상 여행을 계획하고 있나요?' : '날짜와 취향만 바꿔서 내 일정으로'}</h2>
          <p className="mt-1.5 text-[14px] text-text-2">{dayTrip ? '여행지만 입력란에 채워 드려요. 날짜와 취향을 더해 보세요.' : '여행 날짜와 예산에 맞춰 나만의 코스를 만들어 보세요.'}</p>
          <div className="mt-4 flex justify-center">
            {start}
          </div>
          <p className="mt-4 text-xs text-muted">
            <Link href={`/trips/${region}`} className="underline hover:text-foreground">{info.name} 여행 코스 전체 보기</Link>
            {!hasUnknownLeg && !needsReview && <> {' · '}검수일 {trip.reviewedAt}</>}
          </p>
          {trip.days.some((d) => d.stops.some((st) => st.imageUrl?.includes('visitkorea.or.kr'))) && (
            <p className="mt-1 text-xs text-muted-2">장소 사진 출처: 한국관광공사</p>
          )}
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
