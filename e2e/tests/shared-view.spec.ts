import { createServer, type Server } from 'node:http';
import { expect, test } from '@playwright/test';

/** 공유 화면은 서버에서 백엔드를 읽어 page.route로 대신할 수 없으므로 8080에 대역 서버를 띄운다. */
const place = (id: number, name: string, latitude: number, longitude: number) => ({
  id, name, address: '인천광역시 중구', latitude, longitude, category: 'Landmarks and Outdoors', region: '인천', country: 'KR',
  rating: null, priceLevel: null, openingHours: null, imageUrl: null,
});
const step = (id: number, dayNumber: number, stepOrder: number, startTime: string, endTime: string, at: unknown) => ({
  id, dayNumber, stepOrder, startTime, endTime, place: at, transportationMode: null, transportationDuration: null,
  transportationDistance: null, transportationCost: null, notes: null, userNotes: null, estimatedCost: null, alternatives: [],
});
const itinerary = {
  id: 1, title: '인천 개항장과 월미도', destination: '인천', status: 'DRAFT', storyStatus: 'DONE',
  startDate: '2026-12-09', endDate: '2026-12-10', totalBudget: 500000, estimatedCost: 165000, coverImage: null,
  createdAt: '2026-12-01T00:00:00', tags: ['월미도'],
  steps: [
    step(1, 1, 1, '09:30', '11:00', place(1, '인천 차이나타운', 37.475, 126.618)),
    step(2, 1, 2, '11:22', '12:32', place(2, '제물포구락부', 37.476, 126.622)),
    step(3, 2, 1, '10:00', '11:00', place(3, '송도 센트럴파크', 37.392, 126.639)),
  ],
};

let server: Server | null = null;

test.beforeAll(async () => {
  const candidate = createServer((req, res) => {
    const found = req.url === '/api/shared/e2e-token';
    res.writeHead(found ? 200 : 404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: found, data: found ? itinerary : null, error: null }));
  });
  const listening = await new Promise<boolean>((resolve) => {
    candidate.once('error', () => resolve(false));
    candidate.listen(8080, () => resolve(true));
  });
  server = listening ? candidate : null;
});
test.afterAll(() => { server?.close(); });
test.beforeEach(() => test.skip(!server, '8080을 다른 백엔드가 쓰고 있어 대역을 띄울 수 없음'));

test('공유 화면은 상단 막대 없이 일정 상세와 같은 작업 영역을 읽기 전용으로 보인다', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/shared/e2e-token');

  const workspace = page.locator('[data-trip-workspace]');
  expect((await workspace.boundingBox())?.y).toBeLessThan(20);
  await expect(page.getByRole('banner')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: '인천 개항장과 월미도' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'SHG trip 홈으로 이동' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'SHG trip' })).toHaveAttribute('href', '/');
  await expect(page.getByRole('link', { name: '나도 만들기' })).toHaveAttribute('href', '/');
  await expect(page.getByRole('region', { name: '여행 지도' }).getByTitle('1번 인천 차이나타운')).toBeVisible();
  await expect(page.getByText('11:22', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '일정 더보기' })).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(/예산|500,000|165,000/);
  // 확대·축소 버튼은 왼쪽 위의 여행 정보 카드에 가리지 않게 오른쪽 아래에 둔다.
  await expect(page.locator('.leaflet-bottom.leaflet-right .leaflet-control-zoom')).toBeVisible();
  await expect(page.locator('.leaflet-top.leaflet-left .leaflet-control-zoom')).toHaveCount(0);

  await page.getByRole('tab', { name: /2일차/ }).click();
  await expect(page.getByRole('heading', { name: '송도 센트럴파크' })).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.getByRole('link', { name: '내 여행 홈으로 이동' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /여행 전환/ })).toHaveCount(0);
  await page.getByRole('button', { name: '여행 정보', exact: true }).click();
  await expect(page.getByRole('dialog', { name: '여행 상세 정보' })).toContainText('인천 개항장과 월미도');
});

test('모바일 공유 화면은 일정과 지도를 오간다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/shared/e2e-token');

  await expect(page.getByRole('link', { name: 'SHG trip' })).toBeInViewport();
  const views = page.getByRole('group', { name: '일정·지도 보기' });
  await views.getByRole('button', { name: '지도', exact: true }).click();
  await expect(page.getByRole('region', { name: '여행 지도' }).getByTitle('1번 인천 차이나타운')).toBeVisible();
  await expect(page.getByRole('link', { name: 'SHG trip' })).toBeInViewport();
  await views.getByRole('button', { name: '일정', exact: true }).click();
  await expect(page.getByRole('heading', { name: '인천 차이나타운' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
