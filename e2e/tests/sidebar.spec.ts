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

async function openDestinations(page: Page) {
  await expect(page.locator('#app-sidebar')).toHaveCount(0);
  const trigger = page.getByRole('button', { name: '여행지별 보기' });
  await trigger.click();
  const menu = page.getByRole('navigation', { name: '여행지별 일정' });
  await expect(menu).toBeVisible();
  return menu;
}

async function openTripsDrawer(page: Page) {
  await page.getByRole('button', { name: /^내 여행$|여행 전환$/ }).click();
  await expect(page.getByRole('dialog', { name: '내 여행' })).toBeVisible();
}

test('여행 목록에서 지도 엔진을 준비해도 여행지 타일은 요청하지 않는다', async ({ page }) => {
  await page.clock.install();
  await mockTrips(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  const requests: string[] = [];
  await page.route('https://tiles.openfreemap.org/**', route => {
    const url = new URL(route.request().url());
    requests.push(url.pathname);
    return route.fulfill({ json: { sprite: url.origin + '/sprites/test/icons' } });
  });
  const worker = page.waitForEvent('worker', { predicate: w => w.url().endsWith('/maplibre-gl-worker.mjs') });
  await page.goto(ROUTES.trips);
  const firstCard = page.getByRole('article').first().getByRole('button').first();
  await firstCard.waitFor();
  // 유휴 준비 예약이 61초 점프 시점에 실행돼 워커 수명을 다시 연장하지 않게 한다.
  await page.clock.runFor(1500);
  await firstCard.hover();
  await worker;
  for (const card of await page.getByRole('article').all()) {
    await card.getByRole('button').first().focus();
  }
  await expect.poll(() => requests.length).toBe(5);
  expect(requests.sort()).toEqual([
    '/fonts/Noto%20Sans%20Regular/0-255.pbf', '/planet', '/sprites/test/icons.json',
    '/sprites/test/icons.png', '/styles/positron',
  ]);
  await expect(page.locator('.leaflet-container, canvas')).toHaveCount(0);
  await page.clock.fastForward(61_000);
  await expect.poll(() => page.workers().filter(w => w.url().endsWith('/maplibre-gl-worker.mjs')).length).toBe(0);
});

test('데이터 절약 모드에서는 목록과 카드 초점에서 지도 자료를 받지 않는다', async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }));
  await mockTrips(page);
  const requests: string[] = [];
  await page.route('https://tiles.openfreemap.org/**', route => {
    requests.push(route.request().url());
    return route.abort();
  });
  await page.goto(ROUTES.trips);
  await page.getByRole('article').first().getByRole('button').first().focus();
  await page.clock.fastForward(5000);
  await expect(page.getByRole('searchbox')).toBeVisible();
  expect(requests).toEqual([]);
  expect(page.workers().filter(w => w.url().endsWith('/maplibre-gl-worker.mjs'))).toHaveLength(0);
});

test('기본 표지 축소본이 실패하면 원본으로 복구한다', async ({ page }) => {
  await mockTrips(page, { items: [{ ...trips[0], destination: '교토' }] });
  let attempted = false;
  await page.route('**/landing/small/shg-demo-kyoto.webp', route => {
    attempted = true;
    return route.abort();
  });
  await page.goto(ROUTES.trips);
  const image = page.getByRole('article').first().locator('img');
  await expect(image).toHaveJSProperty('src', new URL('/landing/shg-demo-kyoto.jpg', page.url()).href);
  await expect.poll(() => image.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  expect(attempted).toBe(true);
});

test('대표 여행의 상세 조회가 늦거나 실패해도 날짜와 일정 바로가기가 남는다', async ({ page }) => {
  await mockTrips(page, { items: [trips[0]] });
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/proxy/itineraries/9101', async route => {
    await pending;
    await route.fulfill({ status: 503, json: { success: false } });
  });
  await page.goto(ROUTES.trips);
  const preview = page.getByRole('navigation', { name: '날짜별 일정' });
  const link = preview.getByRole('link');
  try {
    await expect(link).toHaveAttribute('href', ROUTES.tripDay(9101, 1));
    await expect(preview).toContainText(trips[0].destination);
    await expect(preview.locator('[aria-busy=true]')).toBeVisible();
  } finally {
    release();
  }
  await expect(preview.locator('[aria-busy=false]')).toBeVisible();
  await expect(link).toBeVisible();
});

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

for (const detail of [false, true]) {
  test(`${detail ? '일정 상세' : '내 여행'} 새로고침 시 세션과 데이터 조회 사이에 골격이 다시 깜빡이지 않는다`, async ({ page }) => {
    await mockTrips(page);
    await page.setViewportSize({ width: detail ? 1440 : 390, height: 844 });
    await page.emulateMedia({ reducedMotion: detail ? 'no-preference' : 'reduce' });
    const main = page.getByRole('main');
    const ready = main.locator(detail ? '[data-step-id]' : 'article').first();
    await page.goto(detail ? ROUTES.trip(9101) : ROUTES.trips);
    await expect(ready).toBeVisible();

    let releaseSession!: () => void;
    let releaseTrips!: () => void;
    const session = new Promise<void>(resolve => { releaseSession = resolve; });
    const trips = new Promise<void>(resolve => { releaseTrips = resolve; });
    await page.route('**/api/auth/session', async route => { await session; await route.fallback(); });
    const requests: string[] = [];
    await page.route('**/api/proxy/itineraries**', async route => {
      requests.push(route.request().url());
      await trips;
      await route.fallback();
    });
    const loading = main.locator('[data-trip-loading]');
    const rect = () => loading.evaluate(el => {
      const { x, y, width } = el.getBoundingClientRect();
      return { x, y, width };
    });
    const sidebar = page.locator('#app-sidebar');
    try {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(loading).toBeVisible();
      await expect(main).toHaveCSS('opacity', '1');
      await expect(ready).toHaveCount(0);
      await expect(sidebar).toHaveCount(0);
      expect(requests).toHaveLength(0);
      const initial = await rect();
      if (detail) {
        const rows = loading.locator('[data-pending-visits] > div');
        await expect(rows.first()).toBeVisible();
        const heights = await rows.evaluateAll(items => items.map(item => item.clientHeight));
        expect(Math.min(...heights)).toBeGreaterThanOrEqual(120);
      }
      await main.evaluate(el => el.addEventListener('animationstart', event => {
        if (event.target === el) el.setAttribute('data-restarted', 'true');
      }));
      releaseSession();
      await expect.poll(() => requests.length).toBeGreaterThan(0);
      await expect(sidebar).toHaveCount(0);
      if (detail) expect(requests.every(url => new URL(url).pathname === '/api/proxy/itineraries/9101')).toBe(true);
      expect(await rect()).toEqual(initial);
      await expect(main).toHaveCSS('opacity', '1');
      await expect(main).not.toHaveAttribute('data-restarted', 'true');
      expect(await page.evaluate(() => document.getAnimations().some(
        animation => animation.effect?.getTiming().iterations === Infinity,
      ))).toBe(false);
    } finally {
      releaseSession();
      releaseTrips();
    }
    await expect(ready).toBeVisible();
    await expect(loading).toHaveCount(0);
  });
}

test('일정 상세는 전체 폭을 쓰고 내 여행 목록을 열어도 본문 크기와 스크롤을 유지한다', async ({ page }) => {
  await mockTrips(page);
  await page.goto(ROUTES.trip(9101));
  const main = page.locator('main');
  const open = page.getByRole('main').getByRole('button', { name: /^(내 여행|홋카이도.*여행 전환)$/ });
  const drawer = page.getByRole('dialog', { name: '내 여행' });
  for (const [width, height] of [[1440, 900], [1024, 768], [1023, 768], [768, 1024], [375, 812], [320, 568], [568, 320]]) {
    await page.setViewportSize({ width, height });
    await expect(open).toBeInViewport({ ratio: 1 });
    const home = main.getByRole('link', { name: width < 1024 ? '내 여행 홈으로 이동' : 'SHG trip 홈으로 이동' });
    await expect(home).toHaveAttribute('href', ROUTES.trips);
    await expect(home).toBeInViewport({ ratio: 1 });
    const target = (await home.boundingBox())!;
    expect(target.height).toBe(44);
    expect(target.width).toBeGreaterThanOrEqual(44);
    const size = width < 1024 ? 24 : 26;
    expect(await home.locator('span').boundingBox()).toMatchObject({ width: size, height: size });
    const next = width < 1024 ? open : main.getByRole('tablist');
    expect(target.x + target.width).toBeLessThanOrEqual((await next.boundingBox())!.x);
    if (width < 1024) {
      await expect(home).toHaveText('내 여행');
      await expect(main.getByRole('button', { name: '내 여행', exact: true })).toHaveCount(0);
      const trigger = (await open.boundingBox())!;
      expect(trigger.y).toBeCloseTo(target.y, 0);
      const actions = (await main.locator('[data-trip-actions]').boundingBox())!;
      expect(trigger.x + trigger.width).toBeLessThanOrEqual(actions.x);
      expect(Math.abs(actions.y + actions.height / 2 - target.y - target.height / 2)).toBeLessThanOrEqual(1);
      expect(Math.min(trigger.width, trigger.height)).toBeGreaterThanOrEqual(44);
    }
    await expect(open).toHaveAttribute('aria-expanded', 'false');
    await expect(drawer).toHaveCount(0);
    const box = await main.boundingBox();
    expect(box).toMatchObject({ x: 0, y: 0, width, height });
    await expect(page.getByRole('banner')).toHaveCount(0);
    await open.click();
    const panel = (await drawer.boundingBox())!;
    expect(panel.x + panel.width / 2).toBeCloseTo(width / 2, 0);
    expect(panel.y + panel.height / 2).toBeCloseTo(height / 2, 0);
    expect(panel.width).toBeLessThan(width);
    await expect(drawer).toBeInViewport({ ratio: 1 });
    await expect(drawer.getByRole('link', { name: /삿포로 맛집/ })).toBeInViewport({ ratio: 1 });
    await expect(drawer.getByRole('link', { name: '새 여행' })).toBeInViewport({ ratio: 1 });
    if (height === 320) {
      await drawer.getByRole('button', { name: '사용자 메뉴' }).click();
      await expect(drawer.getByText('e2e@invalid')).toBeInViewport({ ratio: 1 });
      const withdraw = drawer.getByRole('button', { name: '회원 탈퇴' });
      await withdraw.focus();
      await expect(withdraw).toBeInViewport({ ratio: 1 });
      await page.keyboard.press('Escape');
      await expect(drawer).toBeVisible();
    }
    await expect(main.locator('..')).toHaveAttribute('inert', '');
    expect(await main.boundingBox()).toEqual(box);
    await page.mouse.click(3, height / 2);
    await expect(open).toBeFocused();
    expect(await main.boundingBox()).toEqual(box);
  }
  await open.click();
  await drawer.getByRole('searchbox').fill('라멘');
  await page.setViewportSize({ width: 1280, height: 820 });
  await expect(drawer.getByRole('link', { name: /라멘과 포장마차/ })).toBeInViewport({ ratio: 1 });
  await drawer.getByRole('link', { name: '전체 보기' }).click();
  await expect(page).toHaveURL(ROUTES.trips);
});

test('여행지 펼침과 검색으로 일정을 고르고 새 여행과 목록으로 이동한다', async ({ page }) => {
  await mockTrips(page);
  await page.goto(ROUTES.trips);
  const sidebar = page.locator('#app-sidebar');
  const menu = await openDestinations(page);
  const fukuoka = menu.getByRole('button', { name: '후쿠오카', exact: true });
  await fukuoka.click();
  await expect(fukuoka).toHaveAttribute('aria-expanded', 'true');
  const cityTrips = menu.getByRole('list', { name: '후쿠오카 일정' });
  await expect(cityTrips.getByRole('link')).toHaveCount(2);
  await expect(cityTrips.getByRole('link', { name: /겨울 노을/ })).toContainText('확정됨');

  // 목록 화면의 검색은 본문 한 곳이고 카드를 거른다.
  await expect(page.getByRole('searchbox')).toHaveCount(1);
  const main = page.getByRole('main');
  await main.getByRole('searchbox').fill('겨울 노을');
  await expect(menu).toBeHidden();
  await expect(main.getByRole('button', { name: '일정 메뉴', exact: true })).toHaveCount(1);
  await main.getByRole('searchbox').press('Escape');
  await expect(main.getByRole('searchbox')).toHaveValue('');
  await page.getByRole('main').getByRole('button', { name: '새 여행', exact: true }).click();
  await expect(page).toHaveURL(ROUTES.newTrip);
  await openTripsDrawer(page);
  await sidebar.getByRole('button', { name: '후쿠오카', exact: true }).click();

  const search = sidebar.getByRole('searchbox');
  await search.fill('없는 여행지');
  await expect(sidebar.getByRole('status')).toHaveText('일치하는 여행이 없어요.');
  await search.press('Escape');
  await expect(sidebar.getByRole('list', { name: '후쿠오카 일정' })).toBeVisible();
  await search.fill('라멘');
  await search.press('Enter');
  await expect(page).toHaveURL(ROUTES.trip(9103));
  await openTripsDrawer(page);
  await expect(sidebar.getByRole('link', { name: /라멘과 포장마차/ })).toHaveAttribute('aria-current', 'page');
  await expect(sidebar.getByRole('link', { name: /라멘과 포장마차/ })).toContainText('계획 중');
  await sidebar.getByRole('link', { name: '새 여행', exact: true }).click();
  await expect(page).toHaveURL(ROUTES.newTrip);
  await openTripsDrawer(page);
  await expect(sidebar.getByRole('heading', { name: '내 여행' })).toBeVisible();
  await sidebar.getByRole('link', { name: '전체 보기' }).click();
  await expect(page).toHaveURL(ROUTES.trips);
});

test('같은 일정을 검색에서 고르거나 뒤로 가도 현재 여행지가 열린다', async ({ page }) => {
  await mockTrips(page);
  await page.goto(ROUTES.trip(9101));
  const sidebar = page.getByRole('dialog', { name: '내 여행' });
  await openTripsDrawer(page);
  const currentLink = sidebar.getByRole('link', { name: /삿포로 맛집/ });
  const search = sidebar.getByRole('searchbox');
  await sidebar.getByRole('button', { name: '후쿠오카', exact: true }).click();
  await expect(currentLink).toBeHidden();
  await search.fill('삿포로');
  await currentLink.click();
  await expect(sidebar).toBeHidden();
  await openTripsDrawer(page);
  await expect(search).toHaveValue('');
  await expect(currentLink).toHaveAttribute('aria-current', 'page');
  await expect(sidebar.getByRole('button', { name: '홋카이도', exact: true })).toHaveAttribute('aria-expanded', 'true');

  await search.fill('겨울 노을');
  await search.press('Enter');
  await expect(page).toHaveURL(ROUTES.trip(9102));
  await page.goBack();
  await expect(page).toHaveURL(ROUTES.trip(9101));
  await openTripsDrawer(page);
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

test('헤더 없는 상세에서 여행 목록을 닫아도 지도 선택과 초점이 유지되고 계정 설정을 쓸 수 있다', async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockTrips(page);
  await page.goto(ROUTES.trip(9101));
  const sidebar = page.getByRole('dialog', { name: '내 여행' });
  const open = page.getByRole('button', { name: '내 여행', exact: true });
  await expect(page.getByRole('banner')).toHaveCount(0);
  const map = page.getByRole('region', { name: '여행 지도' });
  const marker = map.getByTitle('1번 홋카이도 신궁', { exact: true });
  await expect(marker).toBeVisible();
  await marker.click();
  const popup = map.getByRole('region', { name: '지도에서 선택한 장소' });
  await expect(popup).toContainText('홋카이도 신궁');
  await page.screenshot({ path: info.outputPath('sidebar-desktop-light.png') });
  const before = await open.boundingBox();
  expect(before).not.toBeNull();
  const mapOpen = await map.boundingBox();

  expect(mapOpen).toMatchObject({ y: 0, height: 900 });
  await open.press('Enter');
  const close = sidebar.getByRole('button', { name: '내 여행 닫기' });
  await expect(close).toBeFocused();
  await close.press('Escape');
  await expect(open).toBeFocused();
  await expect(open).toHaveAttribute('aria-expanded', 'false');
  expect(await open.boundingBox()).toEqual(before);
  expect(await map.boundingBox()).toEqual(mapOpen);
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
  await close.click();
  expect(await open.boundingBox()).toEqual(before);
  await expect(open).toBeFocused();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.screenshot({ path: info.outputPath('detail-dark.png') });

  await open.click();
  await expect(sidebar.getByRole('link', { name: /삿포로 맛집/ })).toHaveAttribute('aria-current', 'page');
  await close.click();
  await page.getByRole('button', { name: '일정 더보기' }).click();
  await page.getByRole('button', { name: '일정 편집', exact: true }).click();
  await page.getByRole('button', { name: '편집 완료' }).click();
  await page.getByRole('link', { name: 'SHG trip 홈으로 이동' }).press('Enter');
  await expect(page).toHaveURL(ROUTES.trips);
});

test('작은 화면에서도 계정 안내와 취소 버튼까지 스크롤할 수 있다', async ({ page }) => {
  await mockTrips(page);
  for (const [width, height] of [[568, 320], [320, 568], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await page.goto(ROUTES.trips);
    await expect(page.locator('#app-sidebar')).toHaveCount(0);
    const profile = page.getByRole('button', { name: '사용자 메뉴' });
    for (const name of ['회원 탈퇴', '닉네임 변경']) {
      await profile.click();
      await page.getByRole('button', { name, exact: true }).click();
      const dialog = page.getByRole('dialog', { name, exact: true });
      await expect(dialog).toBeVisible();
      const box = (await dialog.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(16);
      expect(box.y + box.height).toBeLessThanOrEqual(height - 16);
      await dialog.getByRole('heading', { name }).scrollIntoViewIfNeeded();
      await expect(dialog.getByRole('heading', { name })).toBeInViewport({ ratio: 1 });
      const cancel = dialog.getByRole('button', { name: '취소' });
      await expect(cancel).toBeInViewport({ ratio: 1 });
      await cancel.click();
      await expect(profile).toBeFocused();
    }
  }
});

test('모바일에서 메뉴를 닫고 일정을 선택한 뒤 지도와 일정으로 돌아온다', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockTrips(page);
  await page.goto(ROUTES.trips);
  const menu = await openDestinations(page);
  await menu.getByRole('button', { name: '후쿠오카' }).press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: '여행지별 보기' })).toBeFocused();
  await openDestinations(page);
  await menu.getByRole('link', { name: /겨울 노을/ }).click();
  await expect(page).toHaveURL(ROUTES.trip(9102));
  const sidebar = page.getByRole('dialog', { name: '내 여행' });
  const open = page.getByRole('main').getByRole('button', { name: /여행 전환$/ });
  await expect(sidebar).toBeHidden();
  await expect(open).toHaveAccessibleName(/후쿠오카.*여행 전환/);
  await open.press('Enter');
  const close = sidebar.getByRole('button', { name: '내 여행 닫기' });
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
  await sidebar.getByRole('button', { name: '홋카이도' }).click();
  await page.screenshot({ path: info.outputPath('sidebar-mobile.png') });
  await sidebar.getByRole('link', { name: /삿포로 맛집/ }).click();
  await expect(page).toHaveURL(ROUTES.trip(9101));
  await expect(sidebar).toBeHidden();
  await expect(open).toHaveAccessibleName(/홋카이도.*여행 전환/);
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

test('지도에서 여행지명으로 상세 정보를 보고 지도로 돌아오거나 같은 도시의 다른 일정으로 전환한다', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await mockTrips(page);
  await page.goto(ROUTES.trip(9102));
  const city = page.getByRole('button', { name: /후쿠오카.*여행 전환/ });
  const drawer = page.getByRole('dialog', { name: '내 여행' });
  const map = page.getByRole('button', { name: '지도', exact: true });
  await map.click();
  await city.click();
  await drawer.getByRole('button', { name: /여행 상세 정보/ }).click();
  const info = page.getByRole('dialog', { name: '여행 상세 정보' });
  await expect(info).toContainText('후쿠오카 겨울 노을 데이트');
  await expect(drawer).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(city).toBeFocused();
  await expect(map).toHaveAttribute('aria-pressed', 'true');
  await city.click();
  await drawer.getByRole('searchbox').fill('라멘');
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(drawer.getByRole('searchbox')).toHaveValue('라멘');
  await page.setViewportSize({ width: 375, height: 812 });
  await drawer.getByRole('link', { name: /라멘과 포장마차/ }).click();
  await expect(page).toHaveURL(ROUTES.trip(9103));
  await city.click();
  await expect(drawer.getByRole('link', { name: /라멘과 포장마차/ })).toHaveAttribute('aria-current', 'page');
});

test('생성 결과로 이동한 뒤에도 내 여행에서 현재 일정을 찾을 수 있다', async ({ page }) => {
  await mockTrips(page);
  await page.addInitScript(({ key, path }) => {
    if (location.pathname === path) sessionStorage.setItem(key, 'sidebar-job');
  }, { key: ACTIVE_JOB_KEY, path: ROUTES.generating });
  await page.route('**/api/proxy/itineraries/generate/sidebar-job/result', (route) =>
    route.fulfill({ json: success(9101) }));
  await page.goto(ROUTES.generating);
  await expect(page).toHaveURL(ROUTES.trip(9101));
  await openTripsDrawer(page);
  await expect(page.getByRole('dialog', { name: '내 여행' }).getByRole('link', { name: /삿포로 맛집/ }))
    .toHaveAttribute('aria-current', 'page');
});

test('목록 없는 게스트도 새 여행과 상세의 로그인 메뉴를 이용할 수 있다', async ({ page }) => {
  await mockTrips(page, { guest: true, items: [] });
  await page.goto(ROUTES.trips);
  const sidebar = page.locator('#app-sidebar');
  await expect(sidebar).toHaveCount(0);
  await expect(page.getByRole('button', { name: '여행지별 보기' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: '로그인' })).toBeVisible();
  await page.getByRole('link', { name: '새 여행', exact: true }).click();
  await expect(page).toHaveURL(ROUTES.newTrip);
  await openTripsDrawer(page);
  await expect(sidebar.getByText('아직 저장한 여행이 없어요.')).toBeVisible();
  await page.goto(ROUTES.trip(9101));
  await openTripsDrawer(page);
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
  await expect(page.getByLabel('내 여행을 불러오는 중')).toBeVisible();
  finishFirstRequest();
  await expect(page.getByText('내 여행을 불러오지 못했어요')).toBeVisible();
  await page.getByRole('button', { name: '다시 시도' }).click();
  const menu = await openDestinations(page);
  await expect(menu.getByRole('button', { name: '후쿠오카', exact: true })).toBeVisible();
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
  const menu = await openDestinations(page);
  await menu.getByRole('button', { name: '오사카' }).click();
  await expect(menu.getByRole('list', { name: '오사카 일정' }).getByRole('link')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await page.getByRole('main').getByRole('button', { name: '새 여행', exact: true }).click();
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
  const menu = await openDestinations(page);
  await menu.getByRole('button', { name: '오사카' }).click();
  const longTitle = menu.getByText(longOsakaTitle, { exact: true });
  await expect(longTitle).toHaveAttribute('title', longOsakaTitle);
  await expect.poll(() => longTitle.evaluate((element) => getComputedStyle(element).webkitLineClamp)).toBe('2');
  await expect.poll(() => menu.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
  await expect(menu.getByRole('button', { name: '여행지 21', exact: true })).toHaveCount(0);
  await expect(menu.getByRole('button', { name: '여행 더 보기' })).toBeVisible();

  await page.keyboard.press('Escape');
  await page.getByRole('main').getByRole('button', { name: '새 여행', exact: true }).click();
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
  await expect(sidebar).toHaveCount(0);
  await openTripsDrawer(page);
  await expect(result).toHaveAttribute('aria-current', 'page');
  await expect(result).toBeInViewport({ ratio: 1 });
  await page.goBack();
  await expect(page).toHaveURL(ROUTES.newTrip);
  await openTripsDrawer(page);
  await sidebar.getByRole('link', { name: '전체 보기' }).click();
  await expect(page).toHaveURL(ROUTES.trips);
  await openDestinations(page);
  await expect(menu.getByRole('button', { name: '여행지 45', exact: true })).toBeVisible();
  await expect(page.getByRole('main').getByText(`${manyTrips.length}개`, { exact: true })).toBeVisible();
});

test('첫 페이지에 없는 일정도 직접 열면 현재 여행지와 일정이 표시된다', async ({ page }) => {
  await mockTrips(page, { items: manyTrips });
  await page.goto(ROUTES.trip(9245));
  await openTripsDrawer(page);
  const sidebar = page.getByRole('dialog', { name: '내 여행' });
  await expect(sidebar.getByRole('button', { name: '여행지 45', exact: true })).toHaveAttribute('aria-expanded', 'true');
  await expect(sidebar.getByRole('link', { name: /마지막에 저장한 여행/ })).toHaveAttribute('aria-current', 'page');
});

test('더 보는 사이에 새 여행이 저장되면 목록 첫 페이지를 다시 맞춘다', async ({ page }) => {
  const items = [...manyTrips];
  await mockTrips(page, { items });
  await page.goto(ROUTES.trips);
  const menu = await openDestinations(page);
  const more = menu.getByRole('button', { name: '여행 더 보기' });
  await expect(more).toBeVisible();

  items.unshift({ ...common, id: 9300, title: '새로 저장한 여행', destination: '서울', status: 'DRAFT' });
  await more.click();
  await expect(menu.getByRole('button', { name: '서울', exact: true })).toBeVisible();
  await expect(menu.getByRole('button', { name: '여행지 20', exact: true })).toHaveCount(0);
  await more.click();
  await expect(menu.getByRole('button', { name: '여행지 20', exact: true })).toHaveCount(1);
  await expect(menu.getByRole('button', { name: '여행지 39', exact: true })).toHaveCount(1);
});


test('키보드로 마지막 여행을 불러오면 새 목록 항목으로 포커스가 이어진다', async ({ page }) => {
  await mockTrips(page, { items: manyTrips.slice(0, 21) });
  await page.goto(ROUTES.trips);
  const menu = await openDestinations(page);
  await menu.getByRole('button', { name: '여행 더 보기' }).press('Enter');
  const loaded = menu.getByRole('button', { name: '여행지 21', exact: true });
  await expect(loaded).toBeFocused();
  await loaded.press('Space');
  await expect(menu.getByRole('link', { name: /테스트 일정 21/ })).toBeVisible();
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
  await openTripsDrawer(page);
  const close = sidebar.getByRole('button', { name: '내 여행 닫기' });
  const active = sidebar.locator('[aria-current="page"]');
  await expect(active).toContainText('보강 완료된 여행', { timeout: 15_000 });
  await close.click();

  const more = page.getByRole('button', { name: '일정 더보기' });
  await more.click();
  await page.getByRole('button', { name: '제목·태그 편집 및 예산 변경' }).click();
  const edit = page.getByRole('dialog', { name: '일정 편집' });
  await edit.getByPlaceholder('여행 제목').fill('고쳐 쓴 이전 여행');
  await edit.getByRole('button', { name: '저장', exact: true }).click();
  await expect(edit).toBeHidden();
  await openTripsDrawer(page);
  await expect(active).toContainText('고쳐 쓴 이전 여행');
  await search.fill('고쳐 쓴 이전 여행');
  await expect(sidebar.getByRole('link', { name: /고쳐 쓴 이전 여행/ })).toHaveAttribute('aria-current', 'page');

  await close.click();
  await more.click();
  await page.getByRole('button', { name: '일정 삭제', exact: true }).click();
  await page.getByRole('dialog', { name: '이 일정을 삭제할까요?' }).getByRole('button', { name: '삭제', exact: true }).click();
  await expect(page).toHaveURL(ROUTES.trips);
  const menu = await openDestinations(page);
  await expect(menu.getByRole('button', { name: '여행지 21', exact: true })).toHaveCount(0);
  await expect(menu.getByRole('button', { name: '여행 더 보기' })).toHaveCount(0);
});

test('화면 폭이 바뀌어도 선택한 상태의 밑줄을 표시하고 상단에서 계정 메뉴를 연다', async ({ page }) => {
  await mockTrips(page);
  await page.goto(ROUTES.trips);
  const filters = page.getByRole('group', { name: '여행 상태' });
  const account = page.getByRole('button', { name: '사용자 메뉴' });
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 740 });
    for (const name of ['예정', '여행 중', '완료', '전체']) {
      const tab = filters.getByRole('button', { name, exact: true });
      await tab.click();
      await expect(tab).toHaveAttribute('aria-pressed', 'true');
      await expect(tab.locator('svg[viewBox="0 0 120 6"]')).toBeVisible();
    }
    await openDestinations(page);
    await account.click();
    await expect(page.getByRole('navigation', { name: '여행지별 일정' })).toBeHidden();
    await expect(page.getByRole('button', { name: '로그아웃' })).toBeInViewport();
    await page.keyboard.press('Escape');
    await expect(account).toBeFocused();
  }
});

test('여행지별 보기를 열고 닫거나 창이 좁아져도 본문에 맞게 검색과 사진을 배치한다', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 15, 12));
  await mockTrips(page, { items: manyTrips.slice(0, 14) });
  await page.goto(ROUTES.trips);
  const main = page.getByRole('main');
  await expect(main.getByRole('article')).toHaveCount(14);
  for (const [width, count] of [[390, 2], [650, 3], [1024, 4], [1440, 6], [1920, 7]]) {
    await page.setViewportSize({ width, height: 800 });
    await expect.poll(() => main.evaluate(el => {
      const search = el.querySelector('[role="search"]')!.getBoundingClientRect();
      const tabs = el.querySelector('[aria-label="여행 상태"]')!.getBoundingClientRect();
      const row = el.querySelector('article')!.parentElement!.getBoundingClientRect();
      const whole = [...el.querySelectorAll('article')].filter(card => {
        const box = card.getBoundingClientRect();
        return box.left >= row.left - 1 && box.right <= row.right + 1;
      });
      return { count: whole.length, searchFirst: search.bottom <= tabs.top, overflow: el.scrollWidth > el.clientWidth };
    })).toEqual({ count, searchFirst: true, overflow: false });
  }
  await page.setViewportSize({ width: 1440, height: 800 });
  const sixth = main.getByRole('article').nth(5);
  const before = await sixth.boundingBox();
  await openDestinations(page);
  await page.keyboard.press('Escape');
  expect(await sixth.boundingBox()).toEqual(before);
  await expect(sixth).toBeInViewport({ ratio: .99 });
});

test('검색창 포커스와 입력 전후 아이콘·본문의 시작점을 유지하고 삭제 메뉴를 카드 안에 맞춘다', async ({ page }) => {
  await mockTrips(page);
  await page.goto(ROUTES.trips);
  const search = page.getByRole('search');
  const input = search.getByRole('searchbox');
  const cards = page.getByRole('article');
  await expect(cards).toHaveCount(trips.length);
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 390, 635, 768, 937, 938, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await input.blur();
    const layout = () => search.evaluate(form => {
      const box = form.getBoundingClientRect();
      const icon = form.querySelector('svg')!.getBoundingClientRect();
      const field = form.querySelector('input')!.getBoundingClientRect();
      const tabs = document.querySelector('[aria-label="여행 상태"]')!.getBoundingClientRect();
      return { x: icon.x - box.x, y: icon.y - box.y, text: field.x - box.x, first: box.bottom <= tabs.top };
    });
    const before = await layout();
    expect(before.first).toBe(true);
    expect(before.x).toBeLessThan(24);
    await input.click();
    expect(await layout()).toEqual(before);
    await input.fill('후쿠오카');
    expect(await layout()).toEqual(before);
    await search.getByRole('button', { name: '검색어 지우기' }).click();
    await expect(cards).toHaveCount(trips.length);
    for (const card of [cards.first(), cards.last()]) {
      const more = card.getByRole('button', { name: '일정 메뉴' });
      const remove = card.getByRole('button', { name: '삭제', exact: true });
      await more.click();
      await expect(remove).toBeInViewport({ ratio: .99 });
      await expect(more).toHaveCSS('width', '44px');
      await expect(more).toHaveCSS('height', '44px');
      const anchor = (await more.locator('svg').boundingBox())!;
      const menu = (await remove.boundingBox())!;
      expect(menu.x + menu.width).toBeCloseTo(anchor.x + anchor.width, 0);
      expect(menu.x).toBeGreaterThanOrEqual((await card.boundingBox())!.x);
      expect(menu.y - anchor.y - anchor.height).toBeGreaterThanOrEqual(6);
      await remove.press('Escape');
      await expect(more).toBeFocused();
    }
  }
});

test('긴 목록은 스크롤 중간과 끝에서도 본문 전체 폭을 쓰고 마지막 메뉴가 열린다', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 15, 12));
  await mockTrips(page, { items: manyTrips });
  await page.goto(ROUTES.trips);
  const main = page.getByRole('main');
  const cards = main.getByRole('article');
  for (const count of [20, 40, 45]) {
    await expect(cards).toHaveCount(count);
    if (count < 45) await main.getByRole('button', { name: '여행 더 보기' }).click();
  }
  const next = main.getByRole('button', { name: '다가오는 여행 다음' });
  const prev = main.getByRole('button', { name: '다가오는 여행 이전' });
  await expect(prev).toBeDisabled();
  await next.click();
  await expect(prev).toBeEnabled();
  await expect(cards.first()).not.toBeInViewport();
  await prev.click();
  await expect(prev).toBeDisabled();
  await cards.last().scrollIntoViewIfNeeded();
  await expect(next).toBeDisabled();
  const menu = cards.last().getByRole('button', { name: '일정 메뉴' });
  await menu.click();
  await expect(cards.last().getByRole('button', { name: '삭제' })).toBeInViewport({ ratio: 1 });
  await menu.press('Escape');
  await main.getByRole('button', { name: '예정', exact: true }).click();
  await expect(cards).toHaveCount(45);
  await expect(next).toHaveCount(0);
  for (const [width, height] of [[1440, 756], [1440, 900], [1024, 600], [390, 844]]) {
    await page.setViewportSize({ width, height });
    for (const fraction of [.5, 1]) {
      await main.evaluate((el, fraction) => { el.scrollTop = (el.scrollHeight - el.clientHeight) * fraction; }, fraction);
      const coverage = await cards.evaluateAll(nodes => {
        const main = nodes[0].closest('main')!.getBoundingClientRect();
        const first = nodes[0].parentElement!.getBoundingClientRect();
        const visible = nodes.map(node => node.getBoundingClientRect())
          // 마지막 줄에 한 장만 남으면 바로 위 줄의 윗부분은 화면 밖에 있다.
          .filter(box => box.bottom > main.top + 44 && box.top < main.bottom - 44);
        return {
          left: visible.some(box => Math.abs(box.left - first.left) < 1),
          right: visible.some(box => Math.abs(box.right - first.right) < 1),
          fits: visible.every(box => box.left >= main.left && box.right <= main.right),
        };
      });
      expect(coverage, width + 'px, ' + fraction).toEqual({ left: true, right: true, fits: true });
    }
  }
  await cards.last().getByRole('button', { name: '일정 메뉴' }).click();
  await expect(cards.last().getByRole('button', { name: /삭제/ })).toBeInViewport();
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

test('비회원은 내 여행에서 상세 주소를 유지한 채 로그인할 수 있다', async ({ page }) => {
  await mockTrips(page, { guest: true });
  await page.goto(ROUTES.trips);
  await expect(page.getByRole('link', { name: '로그인' })).toHaveAttribute('href', /returnTo=.*trips/);
  await page.goto(ROUTES.trip(9101));
  const sidebar = page.getByRole('dialog', { name: '내 여행' });
  await openTripsDrawer(page);
  await expect(sidebar.getByRole('link', { name: '로그인' })).toHaveAttribute('href', /returnTo=.*9101/);
  await sidebar.getByRole('button', { name: '내 여행 닫기' }).click();
  await expect(page.getByRole('button', { name: '내 여행', exact: true })).toBeFocused();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole('link', { name: '내 여행 홈으로 이동' }).click();
  await expect(page).toHaveURL(ROUTES.trips);
});

test('목록을 읽은 뒤 바뀐 제목은 상세를 열면 여행함에 반영된다', async ({ page }) => {
  await mockTrips(page, {
    detailResponse: (detail) => ({ ...detail, title: '보강 완료된 여행', storyStatus: 'DONE' }),
  });
  await page.goto(ROUTES.trips);
  const sidebar = page.getByRole('dialog', { name: '내 여행' });
  const menu = await openDestinations(page);
  await menu.getByRole('button', { name: '홋카이도' }).click();
  await menu.getByRole('link', { name: /삿포로 맛집/ }).click();
  await expect(page).toHaveURL(ROUTES.trip(9101));
  await openTripsDrawer(page);
  await expect(sidebar.locator('[aria-current="page"]')).toContainText('보강 완료된 여행');
});

test('여행 중인 일정을 앞에 두고 다음 출발순, 최근 귀가순으로 구분한다', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 14, 12));
  const items = [
    { ...trips[0], title: '먼저 저장한 여행', startDate: '2027-01-02', endDate: '2027-01-05' },
    { ...trips[1], title: '지난여름', startDate: '2026-07-12', endDate: '2026-07-14' },
    { ...trips[2], title: '주말 여행', startDate: '2026-12-19', endDate: '2026-12-20' },
    { ...trips[1], id: 9104, title: '지금 떠난 여행', startDate: '2026-12-13', endDate: '2026-12-15',
      tags: ['2박 3일', '온천', '온천'] },
    { ...trips[0], id: 9105, title: '지난가을', startDate: '2026-10-02', endDate: '2026-10-03' },
  ];
  await mockTrips(page, { items });
  await page.goto(ROUTES.trips);
  const main = page.getByRole('main');
  const cards = main.getByRole('article');
  await expect(cards.getByRole('heading')).toHaveText(['지금 떠난 여행', '주말 여행', '먼저 저장한 여행', '지난가을', '지난여름']);
  await expect(cards.first()).toContainText('여행 2일차');
  await expect(cards.first().getByText('2박 3일 · #온천', { exact: true })).toBeVisible();
  const search = main.getByRole('searchbox');
  for (const query of ['온천', '#온천']) {
    await search.fill(query);
    await expect(cards.getByRole('heading')).toHaveText(['지금 떠난 여행']);
  }
  await search.clear();
  await expect(cards.nth(1)).toContainText('12.19 (토) - 12.20 (일)');
  await main.getByRole('button', { name: '예정', exact: true }).click();
  await expect(cards.getByRole('heading')).toHaveText(['주말 여행', '먼저 저장한 여행']);
  await main.getByRole('button', { name: '여행 중', exact: true }).click();
  await expect(cards.getByRole('heading')).toHaveText(['지금 떠난 여행']);
});

test('대표 여행에서 오늘의 장소를 보고 해당 날짜로 들어간 다음 다른 날을 고를 수 있다', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 6, 16, 12));
  let requests = 0;
  await mockTrips(page, {
    items: [{ ...trips[0], endDate: '2027-07-17' }],
    detailResponse: detail => {
      requests++;
      return {
        ...detail,
        steps: [1, 2, 3].map(day => ({
          ...detail.steps[0], id: 100 + day, dayNumber: day,
          place: { ...shrine, id: 91 + day, name: '北海道', nameKo: ['오타루', '삿포로', '후라노'][day - 1] },
        })),
      };
    },
  });
  await page.goto(ROUTES.trips);
  const main = page.getByRole('main');
  const preview = main.getByRole('navigation', { name: '날짜별 일정' });
  const today = preview.getByRole('link', { name: /2일차 오늘/ });
  await expect(today).toContainText('삿포로');
  await expect(preview.getByRole('link')).toHaveCount(1);
  await expect(today.locator('time')).toHaveText('09:00');
  await page.setViewportSize({ width: 390, height: 844 });
  const toggle = preview.getByRole('button', { name: '전체 3일 펼치기' });
  const date = (await toggle.boundingBox())!;
  const route = (await today.boundingBox())!;
  const visit = (await today.getByText('일정 보기').boundingBox())!;
  expect(route.y).toBeGreaterThanOrEqual(date.y + date.height);
  expect(visit.x).toBeGreaterThanOrEqual(date.x + date.width);
  await toggle.click();
  await expect(preview.getByRole('link')).toHaveCount(3);
  await preview.getByRole('button', { name: '접기' }).click();
  await page.setViewportSize({ width: 1280, height: 800 });
  await main.getByRole('button', { name: '여행 중', exact: true }).click();
  await main.getByRole('button', { name: '전체', exact: true }).click();
  await expect(today).toBeVisible();
  expect(requests).toBe(1);
  await today.click();
  await expect(page).toHaveURL(ROUTES.tripDay(9101, 2));
  await expect(main.getByRole('tab', { name: /^2일차/ })).toHaveAttribute('aria-selected', 'true');
  const first = main.getByRole('tab', { name: /^1일차/ });
  await first.click();
  await expect(first).toHaveAttribute('aria-selected', 'true');
});

test('작은 화면에서 새 여행은 한 줄로, 긴 동선은 첫 장소와 남은 수로 보인다', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await mockTrips(page, {
    detailResponse: detail => ({
      ...detail,
      steps: ['홋카이도 신궁', '오타루 운하', '삿포로역'].map((name, index) => ({
        ...detail.steps[0], id: 100 + index, stepOrder: index + 1, place: { ...shrine, name },
      })),
    }),
  });
  await page.goto(ROUTES.trips);
  const main = page.getByRole('main');
  const add = main.getByRole('button', { name: '새 여행' });
  await expect(add).toHaveCSS('height', '44px');
  const day = main.getByRole('link', { name: /^1일차/ });
  await expect(day.getByText('홋카이도 신궁')).toBeVisible();
  await expect(day.getByText('오타루 운하')).toBeHidden();
  await expect(day.getByText('외 2곳')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(day.getByText('오타루 운하')).toBeVisible();
  await expect(day.getByText('외 1곳')).toBeVisible();
});

test('지난 여행만 있어도 최근 여행을 열고 연도를 넘긴 일정은 월과 태그로 찾을 수 있다', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 1, 1, 12));
  await mockTrips(page, { items: [
    { ...trips[0], startDate: '2026-12-31', endDate: '2027-01-03', tags: ['온천'] },
    { ...trips[1], startDate: '2025-05-05', endDate: '2025-05-07' },
    { ...trips[2], startDate: '2024-05-05', endDate: '2024-05-07' },
  ] });
  await page.route('**/api/proxy/itineraries/9101', route => route.fulfill({ status: 503 }));
  await page.goto(ROUTES.trips);
  const main = page.getByRole('main');
  const cards = main.getByRole('article');
  await expect(cards.first()).toContainText('최근 여행');
  await expect(main.getByRole('heading', { name: '2025년 여행' })).toBeVisible();
  await expect(main.getByRole('heading', { name: '2024년 여행' })).toBeVisible();
  const search = main.getByRole('searchbox');
  for (const term of ['온천 12월', '2027년 1월 홋카이도', '삿포로 온천']) {
    await search.fill(term);
    await expect(cards.getByRole('heading')).toHaveText([trips[0].title!]);
  }
  await main.getByRole('button', { name: '검색어 지우기' }).click();
  await expect(search).toBeFocused();
  await search.fill('2026년 1월');
  await expect(cards).toHaveCount(0);
  await main.getByRole('button', { name: '전체 여행 보기' }).click();
  await expect(cards).toHaveCount(3);
  await cards.first().getByRole('button', { name: /일정 다시 보기/ }).click();
  await expect(page).toHaveURL(ROUTES.trip(9101));
});

test('내 여행에서 대표 일정 삭제를 취소하거나 확정해도 다음 일정과 메뉴가 남는다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 568 });
  const items = trips.map(item => ({ ...item, startDate: '2099-07-15', endDate: '2099-07-17' }));
  await mockTrips(page, { items, allowEdits: true });
  await page.goto(ROUTES.trips);
  const main = page.getByRole('main');
  const first = main.getByRole('article').first();
  const menu = first.getByRole('button', { name: '일정 메뉴' });
  const remove = first.getByRole('button', { name: '삭제' });
  const modal = page.getByRole('dialog', { name: '이 일정을 삭제할까요?' });
  await menu.click();
  await expect(remove).toBeInViewport({ ratio: 1 });
  await remove.click();
  await modal.getByRole('button', { name: '취소' }).click();
  await expect(menu).toBeFocused();
  await menu.click();
  await remove.click();
  await modal.getByRole('button', { name: '삭제' }).click();
  await expect(main.getByRole('article')).toHaveCount(2);
  await expect(first.getByRole('heading')).toHaveText(trips[1].title!);
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await first.getByRole('button', { name: /겨울 노을/ }).click();
  await expect(page).toHaveURL(ROUTES.trip(9102));
});

test('사진 없는 여행과 깨진 사진은 지역 풍경으로 대체하고 검색·필터 개수를 맞춘다', async ({ page }) => {
  const items = [
    ...trips.map(trip => ({ ...trip, startDate: '2099-06-20', endDate: '2099-06-22' })),
    { ...common, id: 9104, destination: '도쿄', title: '도쿄 주말', status: 'FINALIZED' as const,
      startDate: '2021-08-20', endDate: '2021-08-22', coverImage: 'https://example.org/missing.jpg' },
  ];
  await page.route('https://example.org/missing.jpg', route => route.fulfill({ status: 404, body: '' }));
  await mockTrips(page, { items });
  await page.goto(ROUTES.trips);
  const main = page.getByRole('main');
  const count = main.locator('[aria-live="polite"][aria-atomic="true"]');
  await expect(count).toHaveText('4개');
  await expect(main.locator('[data-landscape="tower"]')).toHaveCount(1);
  await expect(main.locator('[data-landscape="river"]')).toHaveCount(2);
  await main.getByRole('searchbox').fill('후쿠오카');
  await expect(count).toHaveText('2개');
  await main.getByRole('searchbox').clear();
  await main.getByRole('button', { name: '완료', exact: true }).click();
  await expect(count).toHaveText('1개');
  await expect(main.getByRole('article')).toHaveCount(1);
});

test('같은 여행지 사진을 보여 줄 때 원본 표시와 출처를 유지한다', async ({ page }) => {
  const photo = 'https://example.invalid/fukuoka.jpg';
  await page.route(photo, route => route.fulfill({ path: 'public/landing/coast.jpg' }));
  await mockTrips(page, { items: [
    trips[0],
    { ...trips[1], destination: '일본 후쿠오카시', coverImage: photo,
      coverImageLicense: '공공누리 제3유형', coverImageCredit: '사진 제공자' },
    trips[2],
  ] });
  await page.goto(ROUTES.trips);
  const main = page.getByRole('main');
  const card = main.getByRole('article').filter({ hasText: '후쿠오카 라멘' });
  await expect(main.locator('article img')).toHaveCount(2);
  await expect(card.locator('img')).toHaveAttribute('src', photo);
  await expect(card.locator('img')).toHaveCSS('object-fit', 'contain');
  await card.getByRole('button', { name: '사진 출처 보기' }).click();
  await expect(page.getByText('사진 제공자 · 공공누리 제3유형')).toBeVisible();
});

test('예정 필터에서 이전 여행을 불러오면 검색을 지워도 일정이 남는다', async ({ page }) => {
  const items = Array.from({ length: 21 }, (_, i) => ({
    ...common, id: 9600 + i, destination: i === 20 ? '도쿄' : '교토', title: '여행 ' + i,
    startDate: i === 20 ? '2099-12-15' : '2020-11-10',
    endDate: i === 20 ? '2099-12-18' : '2020-11-11',
    status: 'FINALIZED' as const,
  }));
  await mockTrips(page, { items });
  await page.goto(ROUTES.trips);
  const main = page.getByRole('main');
  await main.getByRole('button', { name: '예정', exact: true }).click();
  await expect(main.getByText('불러온 여행에는 없어요')).toBeVisible();
  await main.getByRole('button', { name: '여행 더 보기' }).click();
  await expect(main.getByRole('heading', { name: '여행 20' })).toBeVisible();
  const search = main.getByRole('searchbox');
  await search.fill('도쿄');
  await expect(main.getByRole('heading', { name: '여행 20' })).toBeVisible();
  await search.press('Escape');
  await expect(main.getByRole('heading', { name: '여행 20' })).toBeVisible();
  await expect(main.getByText('1개', { exact: true })).toBeVisible();
});

test('동명 지역의 사진을 섞지 않고 깨진 커버 다음 후보를 사용한다', async ({ page }) => {
  const photo = 'https://example.invalid/trip-cover.jpg';
  const broken = 'https://example.invalid/broken-cover.jpg';
  await page.route(photo, route => route.fulfill({ path: 'public/landing/coast.jpg' }));
  await page.route(broken, route => route.fulfill({ status: 404, body: '' }));
  await mockTrips(page, { items: [
    { ...trips[0], destination: '고성군 (경남)', title: '경남 여행', coverImage: photo },
    { ...trips[1], destination: '고성군 (강원)', title: '강원 여행' },
    { ...trips[2], destination: '도쿄', title: '사진 오류', coverImage: broken },
    { ...trips[2], id: 9104, destination: '도쿄', title: '사진 있음', coverImage: photo },
    { ...trips[2], id: 9105, destination: '도쿄', title: '사진 없음' },
  ] });
  await page.goto(ROUTES.trips);
  const cards = page.getByRole('main').getByRole('article');
  await expect(cards.filter({ hasText: '강원 여행' }).locator('[data-landscape]')).toHaveCount(1);
  for (const title of ['경남 여행', '사진 오류', '사진 없음']) {
    await expect(cards.filter({ hasText: title }).locator('img')).toHaveAttribute('src', photo);
  }
});
