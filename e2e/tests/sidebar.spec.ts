import { expect, test, type Page } from '@playwright/test';
import { ACTIVE_JOB_KEY } from '../../lib/constants/newTrip';
import { ROUTES } from '../../lib/routes';
import type { Itinerary, ItinerarySummary, Place } from '../../lib/types/itinerary';

const common = {
  startDate: '2027-07-15', endDate: '2027-07-19',
  createdAt: '2026-12-01T00:00:00', coverImage: null, tags: [],
};
const trips: ItinerarySummary[] = [
  { ...common, id: 9101, destination: '홋카이도', title: '삿포로 맛집과 후라노 라벤더', status: 'DRAFT' },
  { ...common, id: 9102, destination: '후쿠오카', title: '후쿠오카 겨울 노을 데이트', status: 'FINALIZED' },
  { ...common, id: 9103, destination: '후쿠오카', title: '후쿠오카 라멘과 포장마차 여행', status: 'DRAFT' },
];
const shrine: Place = {
  id: 91, name: '홋카이도 신궁', address: '삿포로 미야가오카', latitude: 43.054, longitude: 141.308,
  category: 'Landmarks and Outdoors', region: '홋카이도', country: 'JP',
  rating: null, priceLevel: null, openingHours: null, imageUrl: null,
};

const success = (data: unknown) => ({ success: true, data, error: null });

async function mockTrips(page: Page, { guest = false, items = trips } = {}) {
  await page.route('**/api/auth/session', (route) => route.fulfill({
    json: success({ isAuthenticated: true, user: { id: 1, email: 'e2e@invalid', nickname: '여행자', guest } }),
  }));
  await page.route('**/api/proxy/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() !== 'GET') {
      await route.abort();
      return;
    }
    if (path === '/api/proxy/itineraries') {
      await route.fulfill({ json: success({
        content: items, totalElements: items.length, totalPages: 1, number: 0, size: 20,
      }) });
      return;
    }
    const summary = trips.find((item) => path === `/api/proxy/itineraries/${item.id}`);
    if (summary) {
      const itinerary: Itinerary = {
        ...summary, totalBudget: null, estimatedCost: null, storyStatus: 'DONE',
        steps: [{
          id: 100, stepOrder: 1, dayNumber: 1, startTime: '09:00', endTime: '10:00', place: shrine,
          transportationMode: null, transportationDuration: null, transportationDistance: null,
          transportationCost: null, notes: null, userNotes: null, estimatedCost: null, alternatives: [],
        }],
      };
      await route.fulfill({ json: success(itinerary) });
      return;
    }
    await route.fulfill({ json: success(null) });
  });
}

test('여행지 펼침과 검색으로 일정을 고르고 새 여행과 목록으로 이동한다', async ({ page }) => {
  await mockTrips(page);
  await page.goto(ROUTES.trips);
  const sidebar = page.getByRole('complementary', { name: '사이드바' });
  const fukuoka = sidebar.getByRole('button', { name: '후쿠오카', exact: true });
  await fukuoka.click();
  await expect(fukuoka).toHaveAttribute('aria-expanded', 'true');
  const cityTrips = sidebar.getByRole('list', { name: '후쿠오카 일정' });
  await expect(cityTrips.getByRole('link')).toHaveCount(2);
  await expect(cityTrips.getByRole('link', { name: /겨울 노을/ })).toContainText('확정됨');

  const search = sidebar.getByRole('searchbox');
  await search.fill('없는 여행지');
  await expect(sidebar.getByRole('status')).toHaveText('일치하는 여행이 없어요.');
  await search.press('Escape');
  await expect(cityTrips).toBeVisible();
  await search.fill('라멘');
  await search.press('Enter');
  await expect(page).toHaveURL(ROUTES.trip(9103));
  await expect(sidebar.getByRole('link', { name: /라멘과 포장마차/ })).toHaveAttribute('aria-current', 'page');
  await expect(sidebar.getByRole('link', { name: /라멘과 포장마차/ })).toContainText('계획 중');
  await sidebar.getByRole('link', { name: '새 여행', exact: true }).click();
  await expect(page).toHaveURL(ROUTES.newTrip);
  await expect(sidebar.getByRole('heading', { name: '내 여행' })).toBeVisible();
  await sidebar.getByRole('link', { name: 'SHG trip 홈으로 이동' }).click();
  await expect(page).toHaveURL(ROUTES.trips);

  await search.fill('없는 여행지');
  const headerSearch = page.getByRole('banner').getByRole('searchbox', { name: '여행 검색' });
  await headerSearch.fill('겨울 노을');
  await page.getByRole('banner').getByRole('button', { name: /겨울 노을 데이트/ }).click();
  await expect(page).toHaveURL(ROUTES.trip(9102));
  await expect(search).toHaveValue('');
  await expect(sidebar.getByRole('link', { name: /겨울 노을 데이트/ })).toHaveAttribute('aria-current', 'page');
});

test('같은 일정을 검색에서 고르거나 뒤로 가도 현재 여행지가 열린다', async ({ page }) => {
  await mockTrips(page);
  await page.goto(ROUTES.trip(9101));
  const sidebar = page.getByRole('complementary', { name: '사이드바' });
  const currentLink = sidebar.getByRole('link', { name: /삿포로 맛집/ });
  const search = sidebar.getByRole('searchbox');
  await sidebar.getByRole('button', { name: '후쿠오카', exact: true }).click();
  await expect(currentLink).toBeHidden();
  await search.fill('삿포로');
  await currentLink.click();
  await expect(search).toHaveValue('');
  await expect(currentLink).toHaveAttribute('aria-current', 'page');
  await expect(sidebar.getByRole('button', { name: '홋카이도', exact: true })).toHaveAttribute('aria-expanded', 'true');

  await search.fill('겨울 노을');
  await search.press('Enter');
  await expect(page).toHaveURL(ROUTES.trip(9102));
  await page.goBack();
  await expect(page).toHaveURL(ROUTES.trip(9101));
  await expect(currentLink).toHaveAttribute('aria-current', 'page');
});

test('한글 조합을 확정하는 Enter는 검색 결과로 이동하지 않는다', async ({ page, context }) => {
  await mockTrips(page);
  await page.goto(ROUTES.trips);
  const sidebar = page.getByRole('complementary', { name: '사이드바' });
  await sidebar.getByRole('button', { name: '홋카이도', exact: true }).waitFor();
  const search = sidebar.getByRole('searchbox');
  await search.focus();
  const session = await context.newCDPSession(page);
  await session.send('Input.imeSetComposition', { text: '삿포로', selectionStart: 3, selectionEnd: 3 });
  await search.press('Enter');
  await expect(search).toHaveValue('삿포로');
  await expect(page).toHaveURL(ROUTES.trips);

  await session.send('Input.insertText', { text: '삿포로' });
  await search.press('Enter');
  await expect(page).toHaveURL(ROUTES.trip(9101));
});

test('라이트·다크에서 로고와 포커스를 유지하고 지도와 사용자 메뉴를 계속 쓸 수 있다', async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockTrips(page);
  await page.goto(ROUTES.trip(9101));
  const sidebar = page.getByRole('complementary', { name: '사이드바' });
  const logo = sidebar.getByRole('link', { name: 'SHG trip 홈으로 이동' });
  const mark = logo.locator('span[aria-hidden="true"]');
  const map = page.getByRole('region', { name: '여행 지도' });
  const marker = map.getByTitle('1번 홋카이도 신궁', { exact: true });
  await expect(marker).toBeVisible();
  await marker.click();
  const popup = map.locator('.leaflet-popup-content');
  await expect(popup).toContainText('홋카이도 신궁');
  await page.screenshot({ path: info.outputPath('sidebar-desktop-light.png') });
  const before = await mark.boundingBox();
  expect(before).not.toBeNull();
  const mapOpen = await map.boundingBox();

  await sidebar.getByRole('button', { name: '사이드바 접기' }).press('Enter');
  const open = sidebar.getByRole('button', { name: '사이드바 열기' });
  await expect(open).toBeFocused();
  await expect(open).toHaveAttribute('aria-expanded', 'false');
  await expect(logo.getByText('SHG trip')).toHaveCount(0);
  expect(await mark.boundingBox()).toEqual(before);
  expect((await map.boundingBox())?.width).toBeGreaterThan(mapOpen?.width ?? 0);
  await expect(popup).toBeVisible();
  await open.press('Space');

  const profile = sidebar.getByRole('button', { name: '사용자 메뉴' });
  await profile.click();
  await sidebar.getByRole('switch', { name: '다크 모드' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await sidebar.getByRole('button', { name: '닉네임 변경' }).click();
  const nickname = page.getByRole('dialog', { name: '닉네임 변경' });
  await expect(nickname).toBeVisible();
  await nickname.getByRole('button', { name: '취소' }).click();
  await expect(profile).toBeFocused();
  await page.screenshot({ path: info.outputPath('sidebar-desktop-dark.png') });
  await sidebar.getByRole('button', { name: '사이드바 접기' }).click();
  expect(await mark.boundingBox()).toEqual(before);
  await page.screenshot({ path: info.outputPath('sidebar-desktop-collapsed.png') });

  await open.click();
  await expect(sidebar.getByRole('link', { name: /삿포로 맛집/ })).toHaveAttribute('aria-current', 'page');
  await page.getByRole('button', { name: '일정 더보기' }).click();
  await page.getByRole('button', { name: '일정 편집', exact: true }).click();
  await page.getByRole('button', { name: '편집 완료' }).click();
});

test('모바일에서 메뉴를 닫고 일정을 선택한 뒤 지도와 일정으로 돌아온다', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockTrips(page);
  await page.goto(ROUTES.trips);
  const sidebar = page.getByRole('complementary', { name: '사이드바' });
  const open = page.getByRole('banner').getByRole('button', { name: '사이드바 열기' });
  await expect(sidebar).toBeHidden();
  await open.press('Enter');
  const close = sidebar.getByRole('button', { name: '사이드바 접기' });
  await expect(close).toBeFocused();
  await close.press('Escape');
  await expect(open).toBeFocused();

  await open.click();
  await page.screenshot({ path: info.outputPath('sidebar-mobile.png') });
  await sidebar.getByRole('link', { name: /삿포로 맛집/ }).click();
  await expect(page).toHaveURL(ROUTES.trip(9101));
  await expect(sidebar).toBeHidden();
  const views = page.getByRole('group', { name: '일정·지도 보기' });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await views.getByRole('button', { name: '지도', exact: true }).click();
    await expect(page.getByRole('region', { name: '여행 지도' }).locator('.leaflet-marker-icon')).toBeVisible();
    await views.getByRole('button', { name: '일정', exact: true }).click();
    await expect(page.getByRole('region', { name: '여행 일정' })).toBeVisible();
  }
  await open.click();
  await expect(sidebar.getByRole('link', { name: /삿포로 맛집/ })).toHaveAttribute('aria-current', 'page');
});

test('생성 결과로 이동한 뒤에도 사이드바에서 현재 일정을 찾을 수 있다', async ({ page }) => {
  await mockTrips(page);
  await page.addInitScript(({ key, path }) => {
    if (location.pathname === path) sessionStorage.setItem(key, 'sidebar-job');
  }, { key: ACTIVE_JOB_KEY, path: ROUTES.generating });
  await page.route('**/api/proxy/itineraries/generate/sidebar-job/result', (route) =>
    route.fulfill({ json: success(9101) }));
  await page.goto(ROUTES.generating);
  await expect(page).toHaveURL(ROUTES.trip(9101));
  await expect(page.getByRole('complementary', { name: '사이드바' }).getByRole('link', { name: /삿포로 맛집/ }))
    .toHaveAttribute('aria-current', 'page');
});

test('목록 없는 게스트도 새 여행과 상세의 로그인 메뉴를 이용할 수 있다', async ({ page }) => {
  await mockTrips(page, { guest: true, items: [] });
  await page.goto(ROUTES.trips);
  const sidebar = page.getByRole('complementary', { name: '사이드바' });
  await expect(sidebar.getByText('여행이 쌓여요')).toBeVisible();
  await sidebar.getByRole('link', { name: '새 여행', exact: true }).click();
  await expect(page).toHaveURL(ROUTES.newTrip);
  await page.goto(ROUTES.trip(9101));
  await expect(sidebar.getByRole('link', { name: /로그인/ })).toBeVisible();
  await expect(sidebar.getByRole('button', { name: /모드로 전환/ })).toBeVisible();
});

test('여행 목록을 불러오지 못하면 다시 시도해 여행지 목록을 복구한다', async ({ page }) => {
  await mockTrips(page);
  let finishFirstRequest!: () => void;
  const firstRequest = new Promise<void>((resolve) => { finishFirstRequest = resolve; });
  await page.route((url) => url.pathname === '/api/proxy/itineraries', async (route) => {
    await firstRequest;
    await route.fulfill({ status: 500, json: { success: false, error: { message: '일시 오류' } } });
  }, { times: 1 });
  await page.goto(ROUTES.trips);
  const sidebar = page.getByRole('complementary', { name: '사이드바' });
  await expect(sidebar.getByLabel('여행 목록을 불러오는 중')).toBeVisible();
  finishFirstRequest();
  await expect(sidebar.getByText('목록을 불러오지 못했어요.')).toBeVisible();
  await sidebar.getByRole('button', { name: '다시 시도' }).click();
  await expect(sidebar.getByRole('button', { name: '후쿠오카', exact: true })).toBeVisible();
});
