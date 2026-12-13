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

async function mockTrips(page: Page, { guest = false, items = trips, detailResponse, allowEdits = false }: {
  guest?: boolean;
  items?: ItinerarySummary[];
  detailResponse?: (detail: Itinerary) => Itinerary;
  allowEdits?: boolean;
} = {}) {
  await page.route('**/api/auth/session', (route) => route.fulfill({
    json: success({ isAuthenticated: true, user: { id: 1, email: 'e2e@invalid', nickname: '여행자', guest } }),
  }));
  await page.route('**/api/proxy/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    if (method === 'GET' && path === '/api/proxy/itineraries') {
      const pageNumber = Number(url.searchParams.get('page') ?? 0);
      const size = Number(url.searchParams.get('size') ?? 20);
      await route.fulfill({ json: success({
        content: items.slice(pageNumber * size, (pageNumber + 1) * size),
        totalElements: items.length,
        totalPages: Math.ceil(items.length / size),
        page: pageNumber,
        size,
      }) });
      return;
    }
    const summary = [...items, ...trips].find((item) => path === `/api/proxy/itineraries/${item.id}`);
    if (summary && allowEdits && method === 'DELETE') {
      items.splice(items.indexOf(summary), 1);
      await route.fulfill({ status: 204 });
      return;
    }
    if (summary && allowEdits && method === 'PUT') Object.assign(summary, request.postDataJSON());
    else if (method !== 'GET') {
      await route.abort();
      return;
    }
    if (summary) {
      const itinerary: Itinerary = {
        ...summary, totalBudget: null, estimatedCost: null, storyStatus: 'DONE',
        steps: [{
          id: 100, stepOrder: 1, dayNumber: 1, startTime: '09:00', endTime: '10:00', place: shrine,
          transportationMode: null, transportationDuration: null, transportationDistance: null,
          transportationCost: null, notes: null, userNotes: null, estimatedCost: null, alternatives: [],
        }],
      };
      await route.fulfill({ json: success(detailResponse?.(itinerary) ?? itinerary) });
      return;
    }
    await route.fulfill({ json: success(null) });
  });
}

async function openTripsDrawer(page: Page) {
  await page.getByRole('button', { name: '내 여행', exact: true }).click();
  await expect(page.getByRole('dialog', { name: '내 여행' })).toBeVisible();
}

test('내 여행에서 사진을 불러오지 못해도 제목과 메뉴가 남고 키보드로 이동할 수 있다', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const item = { ...trips[0], coverImage: 'https://example.invalid/unavailable.jpg', coverImageCredit: '테스트 출처' };
  await mockTrips(page, { items: [item] });
  await page.route('https://example.invalid/**', route => route.abort());
  await page.goto(ROUTES.trips);
  const card = page.getByRole('main').getByRole('article').first();
  await expect(card.getByRole('heading')).toHaveText(item.title!);
  await expect(card.locator('img')).toHaveCount(0);
  await expect(card.getByRole('button', { name: '사진 출처' })).toHaveCount(0);
  const menu = card.getByRole('button', { name: '일정 메뉴' });
  await menu.press('Enter');
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await card.getByRole('button', { name: '삭제' }).press('Escape');
  await expect(menu).toBeFocused();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(page).toHaveURL(/\/app\/trips$/);
  await card.getByRole('button', { name: /삿포로 맛집/ }).press('Space');
  await expect(page).toHaveURL(/\/app\/trips\/9101$/);
});

test('창을 좁히면 열린 목록이 본문을 가리지 않고 다시 넓히면 이전 상태로 돌아간다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 820 });
  await mockTrips(page);
  await page.goto(ROUTES.trip(9101));
  const sidebar = page.getByRole('complementary', { name: '사이드바' });
  const fold = sidebar.getByRole('button', { name: '사이드바 접기' });
  await expect(fold).toBeVisible();
  for (const expanded of [true, false]) {
    if (!expanded) await fold.click();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(sidebar).toBeHidden();
    await expect(page.getByRole('button', { name: '사이드바 열기' })).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 820 });
    await expect(sidebar.locator('#sidebar-fold')).toHaveAttribute('aria-expanded', String(expanded));
  }
});

test('여행지 펼침과 검색으로 일정을 고르고 새 여행과 목록으로 이동한다', async ({ page }) => {
  await mockTrips(page);
  await page.goto(ROUTES.trips);
  const sidebar = page.locator('#app-sidebar');
  const fukuoka = sidebar.getByRole('button', { name: '후쿠오카', exact: true });
  await fukuoka.click();
  await expect(fukuoka).toHaveAttribute('aria-expanded', 'true');
  const cityTrips = sidebar.getByRole('list', { name: '후쿠오카 일정' });
  await expect(cityTrips.getByRole('link')).toHaveCount(2);
  await expect(cityTrips.getByRole('link', { name: /겨울 노을/ })).toContainText('확정됨');

  // 목록 화면의 검색은 본문 한 곳이고 카드를 거른다.
  await expect(sidebar.getByRole('searchbox')).toHaveCount(0);
  const main = page.getByRole('main');
  await main.getByRole('searchbox').fill('겨울 노을');
  await expect(main.getByRole('button', { name: '일정 메뉴', exact: true })).toHaveCount(1);
  await main.getByRole('searchbox').press('Escape');
  await expect(main.getByRole('searchbox')).toHaveValue('');
  await sidebar.getByRole('link', { name: '새 여행', exact: true }).click();
  await expect(page).toHaveURL(ROUTES.newTrip);
  await openTripsDrawer(page);
  await sidebar.getByRole('button', { name: '후쿠오카', exact: true }).click();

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
  await openTripsDrawer(page);
  await expect(sidebar.getByRole('heading', { name: '내 여행' })).toBeVisible();
  await sidebar.getByRole('link', { name: 'SHG trip 홈으로 이동' }).click();
  await expect(page).toHaveURL(ROUTES.trips);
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
  await page.goto(ROUTES.newTrip);
  await openTripsDrawer(page);
  const sidebar = page.locator('#app-sidebar');
  await sidebar.getByRole('button', { name: '홋카이도', exact: true }).waitFor();
  const search = sidebar.getByRole('searchbox');
  await search.focus();
  const session = await context.newCDPSession(page);
  await session.send('Input.imeSetComposition', { text: '삿포로', selectionStart: 3, selectionEnd: 3 });
  await search.press('Enter');
  await expect(search).toHaveValue('삿포로');
  await expect(page).toHaveURL(ROUTES.newTrip);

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
  const popup = map.getByRole('region', { name: '지도에서 선택한 장소' });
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
  const indicator = profile.locator('.lucide-chevron-down');
  await expect(indicator).toBeVisible();
  await expect(indicator).not.toHaveClass(/rotate-180/);
  await profile.click();
  await expect(indicator).toHaveClass(/rotate-180/);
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
  await profile.click();
  await expect(sidebar.getByRole('switch', { name: '다크 모드' })).toBeVisible();
  await page.screenshot({ path: info.outputPath('sidebar-desktop-collapsed.png') });
  await page.keyboard.press('Escape');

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
  const profile = sidebar.getByRole('button', { name: '사용자 메뉴' });
  await profile.click();
  await page.keyboard.press('Escape');
  await expect(sidebar.getByRole('switch', { name: '다크 모드' })).toHaveCount(0);
  await expect(profile).toBeFocused();
  await expect(sidebar).toBeVisible();
  await close.click();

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
  const sidebar = page.locator('#app-sidebar');
  await expect(sidebar.getByText('아직 저장한 여행이 없어요.')).toBeVisible();
  await sidebar.getByRole('link', { name: '새 여행', exact: true }).click();
  await expect(page).toHaveURL(ROUTES.newTrip);
  await openTripsDrawer(page);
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


const longOsakaTitle = '나만의이름으로저장한'.repeat(8);
const manyTrips: ItinerarySummary[] = [
  { ...common, id: 9201, destination: '오사카', title: longOsakaTitle, status: 'DRAFT' },
  ...Array.from({ length: 44 }, (_, index): ItinerarySummary => ({
    ...common,
    id: 9202 + index,
    destination: `여행지 ${index + 2}`,
    title: index === 43 ? '마지막에 저장한 여행' : `테스트 일정 ${index + 2}`,
    status: 'DRAFT',
  })),
];

test('새 여행에서는 첫 저장 여행지가 자동으로 펼쳐지지 않는다', async ({ page }) => {
  await mockTrips(page, { items: manyTrips.slice(0, 2) });
  await page.route('**/api/proxy/trip-chats/current', (route) => route.fulfill({ json: success({
    id: 'sidebar-new-trip', version: 1, status: 'ASKING', history: [], summary: { rows: [], fixes: [], ready: false },
    pending: null, lastExchange: null, back: null,
    question: { id: 'city', slot: 'CITY', kind: 'BASE', title: '어디로 떠나볼까요?',
      placeholder: '여행지 입력', examples: [], examplesOpen: false },
  }) }));
  await page.goto(ROUTES.trips);
  const sidebar = page.locator('#app-sidebar');
  const osaka = sidebar.getByRole('button', { name: '오사카', exact: true });
  await expect(osaka).toHaveAttribute('aria-expanded', 'true');
  await expect(sidebar.getByRole('list', { name: '오사카 일정' }).getByRole('link')).toHaveCount(1);
  await sidebar.getByRole('link', { name: '새 여행', exact: true }).click();
  await expect(page).toHaveURL(ROUTES.newTrip);
  await expect(page.getByRole('main').getByRole('textbox', { name: '답변', exact: true })).toBeVisible();
  await openTripsDrawer(page);
  await expect(osaka).toHaveAttribute('aria-expanded', 'false');
  await expect(sidebar.getByRole('link', { name: new RegExp(longOsakaTitle) })).toBeHidden();
});

test('긴 제목과 긴 목록을 표시하고 두 번째 페이지 실패 뒤에도 이전 여행을 검색한다', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 });
  await mockTrips(page, { items: manyTrips });
  await page.route((url) => url.pathname === '/api/proxy/itineraries' && url.searchParams.get('page') === '1',
    (route) => route.fulfill({ status: 500, json: { success: false, error: { message: '일시 오류' } } }),
    { times: 1 });

  await page.goto(ROUTES.trips);
  const sidebar = page.locator('#app-sidebar');
  const navigation = sidebar.getByRole('navigation', { name: '내 여행' });
  const longTitle = navigation.getByText(longOsakaTitle, { exact: true });
  await expect(longTitle).toHaveAttribute('title', longOsakaTitle);
  await expect.poll(() => longTitle.evaluate((element) => getComputedStyle(element).webkitLineClamp)).toBe('2');
  await expect.poll(() => navigation.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
  await expect(navigation.getByRole('button', { name: '여행지 21', exact: true })).toHaveCount(0);
  await expect(navigation.getByRole('button', { name: '여행 더 보기' })).toBeVisible();

  await sidebar.getByRole('link', { name: '새 여행', exact: true }).click();
  await expect(page).toHaveURL(ROUTES.newTrip);
  await openTripsDrawer(page);
  const search = sidebar.getByRole('searchbox');
  await search.fill('마지막에 저장한 여행');
  await expect(sidebar.getByText('불러온 목록에 일치하는 여행이 없어요.')).toBeVisible();
  await navigation.getByRole('button', { name: '여행 더 보기' }).click();
  await expect(navigation.getByText('이전 여행을 불러오지 못했어요.')).toBeVisible();
  await navigation.getByRole('button', { name: '다시 시도' }).click();
  await expect(navigation.getByRole('button', { name: '여행 더 보기' })).toBeEnabled();
  await navigation.getByRole('button', { name: '여행 더 보기' }).click();
  const result = navigation.getByRole('link', { name: /마지막에 저장한 여행/ });
  await expect(result).toBeVisible();
  await expect(navigation.getByRole('button', { name: '여행 더 보기' })).toHaveCount(0);
  await result.click();
  await expect(page).toHaveURL(ROUTES.trip(9245));
  await expect(result).toHaveAttribute('aria-current', 'page');
  await page.goBack();
  await expect(page).toHaveURL(ROUTES.newTrip);
  await openTripsDrawer(page);
  await sidebar.getByRole('link', { name: 'SHG trip 홈으로 이동' }).click();
  await expect(page).toHaveURL(ROUTES.trips);
  await expect(navigation.getByRole('button', { name: '여행지 45', exact: true })).toBeVisible();
  await expect(page.getByRole('main').getByText('20개', { exact: true })).toBeVisible();
});

test('첫 페이지에 없는 일정도 직접 열면 현재 여행지와 일정이 표시된다', async ({ page }) => {
  await mockTrips(page, { items: manyTrips });
  await page.goto(ROUTES.trip(9245));
  const sidebar = page.getByRole('complementary', { name: '사이드바' });
  await expect(sidebar.getByRole('button', { name: '여행지 45', exact: true })).toHaveAttribute('aria-expanded', 'true');
  await expect(sidebar.getByRole('link', { name: /마지막에 저장한 여행/ })).toHaveAttribute('aria-current', 'page');
});

test('더 보는 사이에 새 여행이 저장되면 목록 첫 페이지를 다시 맞춘다', async ({ page }) => {
  const items = [...manyTrips];
  await mockTrips(page, { items });
  await page.goto(ROUTES.trips);
  const sidebar = page.getByRole('complementary', { name: '사이드바' });
  const more = sidebar.getByRole('button', { name: '여행 더 보기' });
  await expect(more).toBeVisible();

  items.unshift({ ...common, id: 9300, title: '새로 저장한 여행', destination: '서울', status: 'DRAFT' });
  await more.click();
  await expect(sidebar.getByRole('button', { name: '서울', exact: true })).toBeVisible();
  await expect(sidebar.getByRole('button', { name: '여행지 20', exact: true })).toHaveCount(0);
  await more.click();
  await expect(sidebar.getByRole('button', { name: '여행지 20', exact: true })).toHaveCount(1);
  await expect(sidebar.getByRole('button', { name: '여행지 39', exact: true })).toHaveCount(1);
});


test('키보드로 마지막 여행을 불러오면 새 목록 항목으로 포커스가 이어진다', async ({ page }) => {
  await mockTrips(page, { items: manyTrips.slice(0, 21) });
  await page.goto(ROUTES.trips);
  const sidebar = page.getByRole('complementary', { name: '사이드바' });
  await sidebar.getByRole('button', { name: '여행 더 보기' }).press('Enter');
  const loaded = sidebar.getByRole('button', { name: '여행지 21', exact: true });
  await expect(loaded).toBeFocused();
  await loaded.press('Space');
  await expect(sidebar.getByRole('link', { name: /테스트 일정 21/ })).toBeVisible();
});

test('이전 일정의 이야기 보강과 제목 수정·삭제가 여행함에도 반영된다', async ({ page }) => {
  let reads = 0;
  await mockTrips(page, {
    items: manyTrips.slice(0, 21).map((entry) => ({ ...entry })),
    allowEdits: true,
    detailResponse: (detail) => {
      if (detail.id !== 9221) return detail;
      reads++;
      if (reads === 1) return { ...detail, storyStatus: 'PENDING' };
      if (reads === 2) return { ...detail, title: '보강 완료된 여행', storyStatus: 'DONE' };
      return detail;
    },
  });
  await page.goto(ROUTES.newTrip);
  await openTripsDrawer(page);
  const sidebar = page.locator('#app-sidebar');
  const search = sidebar.getByRole('searchbox');
  await search.fill('테스트 일정 21');
  await sidebar.getByRole('button', { name: '여행 더 보기' }).click();
  await sidebar.getByRole('link', { name: /테스트 일정 21/ }).click();
  await expect(page).toHaveURL(ROUTES.trip(9221));
  const active = sidebar.locator('[aria-current="page"]');
  await expect(active).toContainText('보강 완료된 여행', { timeout: 15_000 });

  const more = page.getByRole('button', { name: '일정 더보기' });
  await more.click();
  await page.getByRole('button', { name: '제목·태그 편집 및 예산 변경' }).click();
  const edit = page.getByRole('dialog', { name: '일정 편집' });
  await edit.getByPlaceholder('여행 제목').fill('고쳐 쓴 이전 여행');
  await edit.getByRole('button', { name: '저장', exact: true }).click();
  await expect(active).toContainText('고쳐 쓴 이전 여행');
  await search.fill('고쳐 쓴 이전 여행');
  await expect(sidebar.getByRole('link', { name: /고쳐 쓴 이전 여행/ })).toHaveAttribute('aria-current', 'page');

  await more.click();
  await page.getByRole('button', { name: '일정 삭제', exact: true }).click();
  await page.getByRole('dialog', { name: '이 일정을 삭제할까요?' }).getByRole('button', { name: '삭제', exact: true }).click();
  await expect(page).toHaveURL(ROUTES.trips);
  await expect(sidebar.getByRole('button', { name: '여행지 21', exact: true })).toHaveCount(0);
  await expect(sidebar.getByRole('button', { name: '여행 더 보기' })).toHaveCount(0);
});

test('목록 화면 검색은 첫 페이지에 없는 일정까지 불러와 찾는다', async ({ page }) => {
  await mockTrips(page, { items: manyTrips });
  await page.goto(ROUTES.trips);
  const main = page.getByRole('main');
  await main.getByRole('searchbox').fill('마지막에 저장한 여행');
  await expect(main.getByText('불러온 여행에는 없어요', { exact: true })).toBeVisible();
  const older = main.getByRole('button', { name: '이전 여행에서 더 찾기' });
  await older.click();
  await expect(older).toBeEnabled();
  await older.click();
  await expect(main.getByRole('button', { name: '일정 메뉴', exact: true })).toHaveCount(1);
  await expect(older).toHaveCount(0);
});

test('비회원은 사이드바를 접어도 로그인할 수 있다', async ({ page }) => {
  await mockTrips(page, { guest: true });
  await page.goto(ROUTES.trips);
  const sidebar = page.getByRole('complementary', { name: '사이드바' });
  await sidebar.getByRole('button', { name: '사이드바 접기' }).click();
  await expect(sidebar.getByRole('link', { name: '로그인' })).toBeVisible();
});

test('목록을 읽은 뒤 바뀐 제목은 상세를 열면 여행함에 반영된다', async ({ page }) => {
  await mockTrips(page, {
    detailResponse: (detail) => ({ ...detail, title: '보강 완료된 여행', storyStatus: 'DONE' }),
  });
  await page.goto(ROUTES.trips);
  const sidebar = page.getByRole('complementary', { name: '사이드바' });
  await sidebar.getByRole('link', { name: /삿포로 맛집/ }).click();
  await expect(page).toHaveURL(ROUTES.trip(9101));
  await expect(sidebar.locator('[aria-current="page"]')).toContainText('보강 완료된 여행');
});
