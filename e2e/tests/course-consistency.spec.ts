import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { getAllTrips, getTripDetail, getTripsByRegion, knownCost, tripPrice, tripStats, TRANSPORT_LABEL } from '../../lib/trips/content';
import type { CuratedTrip } from '../../lib/trips/types';
import { getLandingCourses } from '../../components/landing/landingCourses';

const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
const courses = getAllTrips();
const regions = readdirSync('content/trips', { withFileTypes: true }).filter(x => x.isDirectory()).map(x => x.name);

test('모든 공개 코스의 목록·지역·상세와 검수본의 일차, 비용, 이동이 일치한다', async () => {
  let count = 0;
  const landing = getLandingCourses(courses);
  expect(landing.length).toBeGreaterThan(0);
  for (const region of regions) {
    const regional = getTripsByRegion(region);
    const files = readdirSync('content/trips/' + region).filter(f => f.endsWith('.json'));
    expect(regional).toHaveLength(files.length);
    for (const file of files) {
      count++;
      const path = region + '/' + file;
      const detail = 'content/trip-details/' + path;
      const source: CuratedTrip = { ...read('content/trips/' + path), ...(existsSync(detail) && read(detail)) };
      const trip = getTripDetail(region, source.slug)!;
      expect(trip, path).toEqual(regional.find(t => t.slug === source.slug));
      expect(trip, path).toEqual(courses.find(t => t.region === region && t.slug === source.slug));
      expect(trip.days, path).toEqual(source.days);
      expect(trip.transport, path).toBe(source.transport);
      expect(trip.verification, path).toEqual(source.verification);
      expect(trip.reviewedAt, path).toBe(source.reviewedAt);
      expect(trip.title).not.toMatch(/\d박\d/);
      const stops = source.days.flatMap(d => d.stops);
      const km = stops.reduce((n, s) => n + (s.move?.km ?? 0), 0);
      const prices = stops.flatMap(s => s.cost == null ? [] : [s.cost]);
      const sum = prices.length ? prices.reduce((n, v) => n + v, 0) : null;
      expect(tripStats(trip), path).toMatchObject({ stopCount: stops.length, totalKm: Math.round(km), totalCost: sum });
      const preview = landing.find(c => c.href === '/trips/' + region + '/' + source.slug);
      if (!preview) continue;
      expect(preview.overview).toContain(TRANSPORT_LABEL[source.transport]);
      expect(preview.overview).toContain('전체 ' + stops.length + '곳');
      expect(preview.overview).toContain(tripPrice(trip, sum));
      expect(preview.partySize).toBe(source.partySize);
      expect(preview.highlights).toHaveLength(3);
      expect(preview.days.map(d => d.stops.map(s => [s.start, s.move]))).toEqual(source.days.map(d => d.stops.map(s => [s.start, s.move])));
      expect(preview.days.map(d => d.price)).toEqual(source.days.map(d => tripPrice(trip, knownCost(d.stops))));
    }
  }
  expect(count).toBe(courses.length);
  expect(knownCost([])).toBeNull();
});

test('검수한 코스의 정적 HTML에 이동·인원·통화·출처와 검수일을 유지한다', async ({ request }) => {
  for (const t of courses.filter(c => c.verification)) {
    const url = '/trips/' + t.region + '/' + t.slug;
    const response = await request.get(url);
    expect(response.status(), url).toBe(200);
    const html = (await response.text()).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<!--.*?-->/g, '');
    const { stopCount, totalKm, totalCost } = tripStats(t);
    for (const text of [t.title, TRANSPORT_LABEL[t.transport], stopCount + '곳 · ' + totalKm + 'km', '정보 출처와 확인일',
      tripPrice(t, totalCost), '(' + t.partySize + '인)', t.reviewedAt, 'id="course-sources"', 'href="#course-sources"',
      ...t.verification!.sources.map(s => s.href.replaceAll('&', '&amp;'))]) {
      expect(html.includes(text), url + ' ' + text).toBe(true);
    }
  }
});
