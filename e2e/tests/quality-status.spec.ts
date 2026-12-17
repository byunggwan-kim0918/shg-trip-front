import type { Page, Route } from '@playwright/test';
import { test, expect } from '../fixtures/auth';

/**
 * 저장 관문의 판정 안내, 확정하지 않은 정보 표시, 미차감 생성 한도. 일정·목록·대화·생성 API는 대역으로 바꿔 생성 없이 본다.
 */

type Json = Record<string, unknown>;

const ID = 9001;
const DAY2_NOTICE = '2일차 점심과 저녁이 같은 종류예요(할매국밥·돼지국밥 본점). 한 곳을 대안으로 바꿔 보세요.';
const TRIP_NOTICE = "꼭 가고 싶다고 한 '광안리해수욕장'을(를) 일정에 넣지 못했어요.";
const TRIP_NOTICE_TEXT = "꼭 가고 싶다고 한 '광안리해수욕장'을 일정에 넣지 못했어요";
const NEW_DAY_NOTICE = '1일차는 예정된 출발 시각에 맞추기 어려워요.';
const KOREAN = 'Dining and Drinking > Restaurant > Korean Restaurant';
const BEACH = 'Landmarks and Outdoors > Beach';

function place(id: number, name: string, category: string, lat: number, lng: number): Json {
  return {
    id, name, address: '부산 테스트로 1', latitude: lat, longitude: lng, category, region: 'Busan', country: 'KR',
    rating: null, priceLevel: null, openingHours: null, imageUrl: null,
  };
}

const PORK = place(15, '돼지국밥 본점', KOREAN, 35.152, 129.059);
const GALBI = place(14, '해운대 암소갈비', KOREAN, 35.162, 129.165);

function step(id: number, day: number, order: number, start: string, end: string, p: Json, alternatives: Json[] = []): Json {
  return {
    id, stepOrder: order, dayNumber: day, startTime: start, endTime: end, place: p,
    transportationMode: order === 1 ? null : order === 2 ? 'BUS' : 'CAR', transportationDuration: order === 1 ? null : 12,
    transportationDistance: order === 1 ? null : 4.2, transportationCost: null,
    notes: '설명', userNotes: null, estimatedCost: 10000, alternatives, travelEstimated: order !== 1,
  };
}

function itinerary(notices: string[], dinner: Json): Json {
  return {
    id: ID, title: '부산 바다 2일', destination: '부산', startDate: '2026-12-04', endDate: '2026-12-05',
    totalBudget: null, estimatedCost: null, coverImage: null, tags: [], status: 'DRAFT',
    qualityNotices: notices,
    steps: [
      step(1, 1, 1, '10:00', '11:30', place(11, '해운대해수욕장', BEACH, 35.159, 129.160)),
      step(2, 1, 2, '12:00', '13:00', place(12, '해운대 밀면', KOREAN, 35.163, 129.163)),
      step(3, 2, 3, '12:00', '13:00', place(13, '할매국밥', KOREAN, 35.115, 129.040)),
      step(4, 2, 4, '18:00', '19:00', dinner, [
        { id: 41, optionOrder: 1, place: GALBI, notes: null, estimatedCost: 30000 },
      ]),
    ],
  };
}

function summary(id: number, title: string, startDate: string, status: string): Json {
  return {
    id, title, destination: '부산', startDate, endDate: startDate, status,
    createdAt: '2026-11-14T10:00:00+09:00', coverImage: null, tags: [],
  };
}

const ok = (data: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data, error: null }) });

async function mockApis(page: Page, opts: { detail?: Json; list?: Json[] } = {}) {
  await page.route('**/api/auth/session', (route: Route) => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ data: { isAuthenticated: true, user: { id: 1, email: 'e2e@invalid', nickname: 'e2e', profileImage: null, provider: 'kakao' } } }),
  }));
  const list = opts.list ?? [summary(ID, '부산 바다 2일', '2026-12-04', 'DRAFT')];
  await page.route((url) => url.pathname === '/api/proxy/itineraries', (route: Route) =>
    route.fulfill(ok({ content: list, totalElements: list.length, totalPages: 1, number: 0, size: 20 })));
  await page.route(`**/api/proxy/itineraries/${ID}`, (route: Route) =>
    route.fulfill(ok(opts.detail ?? itinerary([DAY2_NOTICE, `여행 전체 · ${TRIP_NOTICE}`], PORK))));
  await page.route(url => url.pathname === `/api/proxy/itineraries/${ID}/steps/4/select-alternative`, (route: Route) =>
    route.fulfill(ok(itinerary([`여행 전체 · ${TRIP_NOTICE}`, NEW_DAY_NOTICE], GALBI))));
  await page.route(`**/api/proxy/itineraries/${ID}/steps/4/alternatives/41/preview`, (route: Route) => route.fulfill(ok({
    incoming: null, outgoing: null, costBefore: 10000, costAfter: 30000, openAtTime: null, closedThatDay: false,
    alreadyOnDay: null, resolvedNotices: [DAY2_NOTICE], newNotices: [], blockedReason: null, nights: 1,
  })));
}

async function mockQuota(page: Page, unbilledUsed: number) {
  await page.route('**/api/proxy/itineraries/generation-quota', (route: Route) => route.fulfill(ok({
    guest: true, used: 1, limit: 5, remaining: 4, resetAt: '2026-12-14T14:05:55+09:00', blockedUntil: null,
    unbilledUsed, unbilledLimit: 3, unbilledResetAt: '2026-11-15T14:07:24+09:00',
  })));
}

const ROWS = [
  { slot: 'CITY', label: '여행지', value: '부산', notes: [], filled: true },
  { slot: 'DATES', label: '날짜', value: '12월 4일(금) ~ 5일(토) · 1박 2일', notes: [], filled: true },
  { slot: 'COMPANY', label: '동행', value: '여자친구랑', notes: [], filled: true },
  { slot: 'MOOD', label: '취향', value: '바다랑 맛집', notes: [], filled: true },
  { slot: 'TRANSPORT', label: '이동', value: '자동차 이용', notes: [], filled: true },
  { slot: 'ANCHORS', label: '정해둔 것', value: '아직 미정', notes: [], filled: true },
];

const reviewId = '7b1c7c1e-0000-4000-8000-000000000001';

async function mockReviewChat(page: Page) {
  await page.route('**/api/proxy/trip-chats**', (route: Route) => route.fulfill(ok({
    id: reviewId, version: 1, status: 'REVIEW', question: null, lastExchange: null,
    history: [], summary: { rows: ROWS, fixes: [], ready: true }, back: null, pending: null, jobId: null, days: null,
  })));
}

/** 생성 화면이 막 시작한 작업에 붙자마자 서버가 관문 거부를 보낸 상황. */
async function openRejectedGeneration(page: Page, conditional = false, chatId: string | null = null, errorCode = 'PLANNING_011') {
  await page.addInitScript(({ id, notes }) => {
    sessionStorage.setItem('shg.newTripJob', JSON.stringify({ jobId: 'job-rejected', days: 2, chatId: id, notes }));
  }, { id: chatId, notes: chatId ? ROWS : [] });
  await page.route('**/api/proxy/itineraries/generate/job-rejected/stream', (route: Route) => route.fulfill({
    status: 200, contentType: 'text/event-stream',
    body: `event: error\ndata: ${JSON.stringify({
      errorCode,
      status: 'error',
      message: '마지막 날 출발 시각까지 공항·역에 닿는 일정을 만들 수 없어 저장하지 않았어요. 출발 시간을 확인한 뒤 다시 만들어 주세요. 생성 횟수는 차감되지 않았어요.',
      conditionalConnections: conditional ? [{
        evidence: 'TIMETABLE_UNVERIFIED', date: '2027-06-01', from: '교통 거점 숙소', to: '출발 공항',
        proposedArrival: '08:20', latestArrival: '09:00', departure: true,
      }] : undefined,
    })}\n\n`,
  }));
  await page.goto('/app/trips/generating');
  await expect(page.getByText(/출발 시간을 확인한 뒤 다시 만들어 주세요/)).toBeVisible();
}

for (const code of ['COMMON_001', 'PLANNING_011']) {
  test(`${code} 실패 이유는 같은 메모에서 한 번만 보여준다`, async ({ page }) => {
    await mockApis(page);
    await mockReviewChat(page);
    await mockQuota(page, 0);
    await openRejectedGeneration(page, false, reviewId, code);
    await page.getByText('요청한 여행 조건').click();
    await expect(page.getByRole('region', { name: '여행 메모' })).toContainText('부산');
    await expect(page.getByText(code, { exact: true })).toBeHidden();
    await page.getByText('오류 상세').click();
    await expect(page.getByText(code, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '조건 수정' }).click();
    await expect(page.getByRole('alert').filter({ hasText: '이전 생성 결과' })).toContainText('출발 시각');
    await expect(page.getByRole('heading', { name: '부산 여행 메모' })).toBeVisible();
    await expect(page).toHaveURL(/\/app\/trips\/new$/);
    await page.reload();
    await expect(page.getByRole('heading', { name: '부산 여행 메모' })).toBeVisible();
    await expect(page.getByText('이전 생성 결과')).toHaveCount(0);
  });
}

test('실패한 상담과 다른 여행에는 이전 요청과 오류가 노출되지 않는다', async ({ page }) => {
  await mockApis(page);
  await mockReviewChat(page);
  await mockQuota(page, 0);
  await openRejectedGeneration(page, false, 'another-chat');
  await page.getByRole('button', { name: '조건 수정' }).click();
  await expect(page.getByRole('heading', { name: '부산 여행 메모' })).toBeVisible();
  await expect(page.getByText(/이전 생성 결과|출발 시각까지/)).toHaveCount(0);
});

async function startGeneration(page: Page, rows = ROWS) {
  await mockApis(page);
  await page.addInitScript((rows) => {
    sessionStorage.setItem('shg.newTripJob', JSON.stringify({
      jobId: 'job-streaming', chatId: null, notes: rows,
    }));
    const original = window.EventSource;
    window.EventSource = new Proxy(original, {
      construct(target, args) {
        if (!String(args[0]).includes('/job-streaming/')) return new target(args[0], args[1]);
        const stream = new EventTarget();
        Object.assign(window, { emitTripEvent: (type: string, data: unknown) => {
          stream.dispatchEvent(new MessageEvent(type, { data: JSON.stringify(data) }));
        } });
        return Object.assign(stream, { close() {}, onerror: null });
      },
    });
  }, rows);
  await page.goto('/app/trips/generating');
  await expect(page.getByRole('heading', { name: rows[0].value + ' 여행' })).toBeVisible();
  return (type: string, data: unknown) => page.evaluate(([event, body]) => {
    (window as unknown as { emitTripEvent: (type: string, data: unknown) => void }).emitTripEvent(event, body);
  }, [type, data] as const);
}

test.describe('quality status', () => {
  test('국내 여행 풍경은 하나로 유지되고 확인한 10% 지점마다 안내판이 바뀐다', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const emit = await startGeneration(page);
    const scene = page.locator('[data-vehicle]');
    const marker = scene.locator('[data-milestone]');
    await expect(scene).toHaveAttribute('data-vehicle', /^(car|train|bus)$/);
    const vehicle = await scene.getAttribute('data-vehicle');
    const directions = scene.locator('[data-left][data-right]');
    const choices = await directions.evaluate(sign => [sign.getAttribute('data-left'), sign.getAttribute('data-right')]);
    expect(choices).toContain(vehicle);
    expect(new Set(choices).size).toBe(2);
    expect(choices.every(ride => ['train', 'bus', 'car'].includes(ride!))).toBe(true);
    await expect(scene.locator('button')).toHaveCount(0);
    await expect(marker).toHaveCount(0);
    await emit('progress', { stage: 'SEARCHING', percentage: 20 });
    await expect(marker).toHaveText('20%');
    await emit('progress', { stage: 'SELECTING', percentage: 50 });
    await expect(page.getByRole('status').filter({ hasText: '여행 코스를 짜고 있어요.' })).toBeVisible();
    for (const value of ['30%', '40%', '50%']) await expect(marker).toHaveText(value);
    await emit('progress', { stage: 'OPTIMIZING', percentage: 65 });
    await expect(marker).toHaveText('60%');
    await emit('progress', { stage: 'OPTIMIZING', percentage: 20 });
    await expect(page.getByText('이동 시간을 계산하고 있어요.')).toBeVisible();
    await expect(marker).toHaveText('60%');
    await expect(directions).toHaveCount(0);
    await expect(scene).toHaveAttribute('data-vehicle', vehicle!);
    await page.getByText('여행 메모', { exact: true }).click();
    await expect(page.getByText('자동차 이용')).toBeVisible();
    await emit('progress', { stage: 'COMPLETE', percentage: 100 });
    await expect(marker).toHaveText('100%');
  });

  test('해외 여행 풍경은 모션 줄이기 상태에서 정지하고 진행률만 갱신된다', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 320, height: 568 });
    const emit = await startGeneration(page, [{ ...ROWS[0], value: '교토' }, ...ROWS.slice(1)]);
    const scene = page.locator('[data-vehicle]');
    await expect(scene).toHaveAttribute('data-vehicle', /^(plane|ship|train)$/);
    await expect(scene).toHaveAttribute('data-moment', 'ride');
    await expect(scene.locator('[data-left]')).toHaveCount(0);
    await expect(scene.locator('button')).toHaveCount(0);
    await emit('progress', { stage: 'OPTIMIZING', percentage: 65 });
    await expect(scene.locator('[data-milestone]')).toHaveText('60%');
    expect(await scene.evaluate(node => node.getAnimations({ subtree: true }).length)).toBe(0);
  });

  test('생성 대기는 받은 날짜만 표시하고 같은 날짜의 재전송을 교체한다', async ({ page }) => {
    const emit = await startGeneration(page);
    await expect(page.getByRole('region', { name: '지금까지 정한 내용' })).toContainText('부산');
    await expect(page.getByText(/약 1분|장소 선별/)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: /일차/ })).toHaveCount(0);
    await emit('progress', { stage: 'OPTIMIZING', percentage: 69 });
    await expect(page.getByText('이동 시간을 계산하고 있어요.')).toBeVisible();
    await emit('step-stream', { dayNumber: 4, steps: [{ name: '태종대', startTime: '15:10:00', category: null }] });
    // 날짜와 완료가 바로 이어지면 긴 목록이 한 프레임 나타나지 않아야 한다.
    expect(await page.getByRole('heading', { name: '4일차' }).count()).toBe(0);
    await expect(page.getByRole('heading', { name: '4일차' })).toBeVisible();
    await expect(page.getByText('태종대', { exact: true })).toBeVisible();
    await emit('step-stream', { dayNumber: 4, steps: [{ name: '국제시장', startTime: null, category: null }] });
    await expect(page.getByText('국제시장', { exact: true })).toBeVisible();
    await expect(page.getByText('태종대', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: '4일차' })).toHaveCount(1);
  });

  test('생성 중 여행함을 열어도 작업이 이어지고, 읽는 중에는 결과로 이동하지 않는다', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 720 });
    const emit = await startGeneration(page);
    await page.route('**/job-streaming/result', route => route.fulfill(ok(ID)));
    const memo = page.getByText('여행 메모', { exact: true });
    await memo.click();
    await expect(page.getByText('바다랑 맛집')).toBeVisible();
    await page.getByRole('button', { name: '내 여행', exact: true }).click();
    const drawer = page.getByRole('dialog', { name: '내 여행' });
    await expect(drawer).toBeVisible();
    await emit('complete', { itineraryId: ID });
    await expect(drawer.getByRole('link', { name: '완성된 일정 보기' })).toBeVisible();
    await expect(page).toHaveURL(/trips\/generating/);
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL('/app/trips/' + ID);
    await expect(page.getByRole('button', { name: '여행 정보 접기' })).toBeVisible();
    const switcher = page.getByRole('button', { name: /여행 전환$/ });
    await expect(switcher).toBeInViewport();
    await switcher.click();
    await expect(drawer).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(switcher).toBeFocused();
    await page.getByRole('button', { name: '여행 정보 접기' }).click();
    await switcher.click();
    await drawer.getByRole('button', { name: /여행 상세 정보/ }).click();
    await expect(page.getByRole('dialog', { name: '여행 상세 정보' })).toBeVisible();
  });

  test('저장 완료 뒤 결과 조회에 실패하면 다시 생성하지 않고 같은 결과를 불러온다', async ({ page }) => {
    const emit = await startGeneration(page);
    let calls = 0;
    await page.route('**/job-streaming/result', route => route.fulfill(++calls === 1 ? { status: 503 } : ok(ID)));
    await emit('complete', { itineraryId: ID });
    await page.getByRole('button', { name: '다시 불러오기' }).click();
    await expect(page).toHaveURL('/app/trips/' + ID);
    expect(calls).toBe(2);
    await expect(page.getByRole('button', { name: '여행 정보 접기' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: '여행 정보 펼치기' })).toBeVisible();
  });

  test('지도 장소 정보는 여행 정보 카드와 액션 영역에 가려지지 않는다', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const stops = [
      place(31, '홋카이도 신궁', BEACH, 43.05447, 141.30792),
      place(32, '스시도코로 기쿠스이', KOREAN, 43.07227, 141.32736),
      place(33, '미기시 요시타로 미술관', BEACH, 43.06222, 141.33489),
    ];
    await mockApis(page, { detail: {
      ...itinerary([], PORK),
      title: '삿포로 맛집과 후라노 라벤더',
      steps: stops.map((stop, index) => step(index + 1, 1, index + 1, '10:00', '11:00', stop)),
    } });
    await page.goto(`/app/trips/${ID}`);

    const map = page.getByRole('region', { name: '여행 지도' });
    const marker = map.locator('[title="2번 스시도코로 기쿠스이"]');
    await expect(marker).toBeVisible();
    const mapBounds = await map.boundingBox();
    await page.getByRole('button', { name: '여행 정보 펼치기' }).click();
    const infoBounds = await page.locator('[data-trip-info]').boundingBox();
    const actionsBounds = await page.locator('[data-trip-actions]').boundingBox();
    expect(mapBounds).not.toBeNull();
    expect(infoBounds).not.toBeNull();
    expect(actionsBounds).not.toBeNull();
    expect(infoBounds!.x).toBeGreaterThanOrEqual(mapBounds!.x);
    expect(infoBounds!.x + infoBounds!.width).toBeLessThanOrEqual(mapBounds!.x + mapBounds!.width);
    expect(infoBounds!.y).toBeGreaterThan(actionsBounds!.y + actionsBounds!.height);
    expect(actionsBounds!.y).toBeGreaterThanOrEqual(mapBounds!.y);
    expect(actionsBounds!.x + actionsBounds!.width).toBeLessThanOrEqual(mapBounds!.x + mapBounds!.width);
    const fit = await map.getByRole('button', { name: /^\d+일차 경로$/ }).boundingBox();
    const zoom = await map.locator('.leaflet-control-zoom').boundingBox();
    expect(fit!.x + fit!.width).toBeCloseTo(zoom!.x, 0);
    expect(fit!.y).toBeCloseTo(zoom!.y, 0);
    expect(fit!.height).toEqual(zoom!.height);
    expect(zoom!.x + zoom!.width).toBeLessThanOrEqual(mapBounds!.x + mapBounds!.width);

    await marker.click();
    const popup = map.getByRole('region', { name: '지도에서 선택한 장소' });
    await expect(popup).toContainText('스시도코로 기쿠스이');
    await expect.poll(() => popup.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const boxes = document.querySelectorAll('[data-trip-info], [data-trip-actions]');
      return [...boxes].some((box) => {
        const outer = box.getBoundingClientRect();
        return rect.left < outer.right && rect.right > outer.left && rect.top < outer.bottom && rect.bottom > outer.top;
      });
    })).toBe(false);

    await page.getByRole('button', { name: '여행 정보 접기' }).click();
    await expect(popup).toBeVisible();
    await page.getByRole('button', { name: '여행 정보 펼치기' }).click();
    await expect(popup).toBeVisible();
    await map.getByRole('button', { name: '장소 정보 닫기' }).click();
    await expect(popup).toBeHidden();
  });

  test('모바일에서 일정을 보는 동안 지도 크기를 유지하고 여러 번 돌아올 수 있다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockApis(page);
    await page.goto(`/app/trips/${ID}`);

    const map = page.locator('section[aria-label="여행 지도"]');
    const leaflet = map.locator('.leaflet-container');
    await expect(leaflet).toBeAttached();
    const expectMeasuredMap = () => expect.poll(() => leaflet.evaluate((element) =>
      Math.min(element.clientWidth, element.clientHeight))).toBeGreaterThan(0);

    await expect(map).toBeHidden();
    await expectMeasuredMap();

    for (let turn = 0; turn < 6; turn++) {
      await page.getByRole('button', { name: '지도', exact: true }).click();
      await expect(map).toBeVisible();
      await expect(map.locator('.shg-step-marker')).toHaveCount(2);
      await expectMeasuredMap();
      await page.getByRole('button', { name: '일정', exact: true }).click();
      await expect(map).toBeHidden();
      await expectMeasuredMap();
    }
  });

  test('좌표가 없는 장소는 건너뛰되 지도 번호는 일정 순서와 일치한다', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    const detail = itinerary([], PORK);
    const steps = detail.steps as Json[];
    steps.splice(1, 0, step(10, 1, 2, '11:30', '11:45', place(100, '휴게소', KOREAN, 0, 0)));
    steps[2].stepOrder = 3;
    await mockApis(page, { detail });
    await page.goto('/app/trips/' + ID);
    const pins = page.locator('.shg-step-marker');
    await expect(pins).toHaveText(['1', '3']);
    await expect(page.locator('.shg-route-arrow')).toHaveCount(0);
    await pins.last().click();
    await expect(page.getByRole('button', { name: '해운대 밀면', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('region', { name: '지도에서 선택한 장소' })).toBeVisible();
    await page.getByRole('button', { name: /^\d+일차 경로$/ }).click();
    await expect(page.getByRole('region', { name: '지도에서 선택한 장소' })).toHaveCount(0);
    await expect(pins).toHaveText(['1', '3']);
  });

  test('여행 정보를 접은 채 날짜를 바꾸고 프로필의 다크 모드를 사용할 수 있다', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await mockApis(page);
    await page.addInitScript(() => localStorage.setItem('theme', 'light'));
    await page.goto(`/app/trips/${ID}`);
    const trips = page.getByRole('button', { name: '내 여행', exact: true });
    await expect(trips).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('banner')).toHaveCount(0);
    await expect(page.locator('#app-sidebar')).toHaveCount(0);
    await page.getByRole('button', { name: '여행 정보 펼치기' }).click();
    const period = page.locator('[data-trip-info] p').filter({ hasText: /· \d박 \d일/ });
    await expect(period).toBeVisible();
    await page.getByRole('button', { name: '여행 정보 접기' }).click();
    const expand = page.getByRole('button', { name: '여행 정보 펼치기' });
    await expect(expand).toHaveAttribute('aria-expanded', 'false');
    await expect(period).toBeHidden();
    await page.getByRole('tab', { name: /2일차/ }).click();
    await expect(expand).toBeVisible();
    await trips.click();
    await page.getByRole('button', { name: '사용자 메뉴' }).click();
    const theme = page.getByRole('switch', { name: '다크 모드' });
    await expect(theme).toHaveAttribute('aria-checked', 'false');
    await theme.focus();
    await page.keyboard.press('Space');
    await expect(theme).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: '사용자 메뉴' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(trips).toBeFocused();
    await expect(expand).toBeVisible();
    await expand.click();
    await expect(period).toBeVisible();
  });

  test('저장 일정의 후속 상담은 남은 랜딩 문장 대신 현재 상담을 연다', async ({ page }) => {
    await mockApis(page);
    await mockReviewChat(page);
    await mockQuota(page, 0);
    await page.goto(`/app/trips/${ID}`);
    await page.evaluate(() => sessionStorage.setItem('shg.newTripSentence', '이전 여행'));
    const forked = page.waitForRequest(req => req.method() === 'POST'
      && req.url().endsWith(`/trip-chats/from-itinerary/${ID}`));
    await page.getByRole('button', { name: '일정 더보기' }).click();
    await page.getByRole('button', { name: '대화로 새 일정 만들기' }).click();
    await forked;
    await expect(page).toHaveURL(/\/trips?\/new/);
    expect(await page.evaluate(() => sessionStorage.getItem('shg.newTripSentence'))).toBeNull();
  });

  test('적도에서 날짜변경선을 건너는 날은 두 방문지 사이에서 주변 장소를 찾는다', async ({ page }) => {
    const detail = { ...itinerary([], PORK), steps: [
      step(1, 1, 1, '10:00', '11:00', place(11, 'West Pier', BEACH, 0, 179.99)),
      step(2, 1, 2, '12:00', '13:00', place(12, 'East Pier', BEACH, 0, -179.99)),
    ] };
    await mockApis(page, { detail });
    await page.route('**/api/proxy/places/search?**', route => route.fulfill(ok({ content: [] })));
    await page.goto(`/app/trips/${ID}`);
    await page.getByRole('button', { name: '일정 더보기' }).click();
    await page.getByRole('button', { name: '일정 편집', exact: true }).click();
    await page.getByLabel('넣을 장소 이름').fill('market');
    const queried = page.waitForRequest(req => new URL(req.url()).pathname === '/api/proxy/places/search');
    await page.getByRole('button', { name: '찾기' }).click();
    const params = new URL((await queried).url()).searchParams;
    expect(params.get('lat')).toBe('0');
    expect(Math.abs(Number(params.get('lng')))).toBeCloseTo(180);
  });

  test('검색 결과가 없을 때만 반경을 넓히고 늦은 이전 요청은 무시한다', async ({ page }) => {
    await mockApis(page);
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    await page.route('**/api/proxy/places/search?**', async route => {
      const params = new URL(route.request().url()).searchParams;
      if (params.get('keyword') === '시장') {
        await pending;
        return route.fulfill(ok({ content: [{ ...GALBI, name: '늦게 도착한 시장' }] }));
      }
      return route.fulfill(ok({ content: params.get('radius') === '30' ? [GALBI] : [] }));
    });
    await page.goto('/app/trips/' + ID);
    await page.getByRole('button', { name: '일정 더보기' }).click();
    await page.getByRole('button', { name: '일정 편집', exact: true }).click();
    const input = page.getByLabel('넣을 장소 이름');
    await input.fill('시장');
    const slow = page.waitForRequest(r => r.url().includes('/places/search?'));
    await input.press('Enter');
    await slow;
    await input.fill('갈비');
    await input.press('Enter');
    await expect(page.getByText(/10km 안에 검색 결과/)).toBeVisible();
    const expand = page.getByRole('button', { name: '30km까지 넓혀 찾기' });
    await expand.click();
    const panel = page.getByRole('region', { name: '1일차에 장소 넣기' });
    await expect(panel.getByText(GALBI.name as string)).toBeVisible();
    const deferred = page.waitForResponse(r => new URL(r.url()).searchParams.get('keyword') === '시장');
    release();
    await deferred;
    await expect(panel.getByText('늦게 도착한 시장')).toHaveCount(0);
    await expect(panel.getByText(GALBI.name as string)).toBeVisible();
    await expect(expand).toHaveCount(0);
  });

  test('시설 왕복권은 성인 추정액만 보이고 요금을 모르는 왕복권은 적지 않는다', async ({ page }) => {
    const detail = itinerary([], PORK);
    detail.costSummary = {
      total: 70240, transportCost: 30240, placeCost: 40000, complete: false, unknownTransportLegs: 1,
      travellers: 2, perPerson: 35120, days: [], excludes: [], transportConfirmed: false, overBudget: null,
      accessFares: [
        { dayNumber: 1, placeId: 11, mode: 'GONDOLA', fare: { units: 2, total: 3600, totalWon: 30240, currency: 'JPY' } },
        { dayNumber: 2, placeId: 13, mode: 'FERRY', fare: { totalWon: null } },
      ],
    };
    await mockApis(page, { detail });
    await page.goto(`/app/trips/${ID}`);
    await page.getByRole('button', { name: '여행 정보 펼치기' }).click();
    await page.getByRole('button', { name: '여행 상세 정보' }).click();
    const details = page.getByRole('dialog', { name: '여행 상세 정보' });
    await expect(details.getByText(/곤돌라 왕복 성인 2명 기준 약 30,240원.*3,600 JPY/)).toBeVisible();
    await expect(details.getByText(/배 왕복/)).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(details).toBeHidden();
    await expect(page.getByText(/배 왕복/)).toHaveCount(0);
    // 금액을 모르는 항목이 있는 합계는 "이상"이고 상태 설명을 붙이지 않는다.
    // Esc로 닫힌 뒤 close 이벤트에서 상세 요약이 정리될 때까지 기다린다.
    const total = page.getByText('70,240원 이상', { exact: true });
    await expect(total).toHaveCount(1);
    await expect(total).toBeVisible();
    await expect(page.getByText(/부분 합계|합계에 넣지/)).toHaveCount(0);
  });

  test('현재 비용과 선택 방문 조정안을 비교한 뒤 편집을 열 수 있다', async ({ page }) => {
    await mockApis(page, { detail: {
      ...itinerary([], PORK),
      totalBudget: 300000,
      budgetComparison: {
        policy: 'TARGET',
        assessment: 'ESTIMATED_OVER',
        optionAssessment: 'UNKNOWN_REMAINS',
        current: { lodging: 120000, meals: 106000, visits: 109800, transport: 18000,
          confirmed: 109800, estimated: 244000, unknown: 2 },
        option: {
          removed: [{ placeId: 40, day: 2, name: '전망 케이블카' }],
          projected: { lodging: 120000, meals: 106000, visits: 55800, transport: 18000,
            confirmed: 55800, estimated: 244000, unknown: 2 },
        },
      },
    } });
    await page.goto(`/app/trips/${ID}`);

    await page.getByRole('button', { name: '여행 정보 펼치기' }).click();
    await page.getByRole('button', { name: '여행 상세 정보' }).click();
    await expect(page.getByText('현재 일정 비용 · 353,800원 이상')).toBeVisible();
    await expect(page.getByText('선택 방문을 줄인 안 · 299,800원 이상 예상')).toBeVisible();
    await expect(page.getByText('53,800원 이상 초과')).toBeVisible();
    await expect(page.getByText('금액을 모르는 항목이 있어 예산 안에 드는지는 알 수 없어요.')).toBeVisible();
    await expect(page.getByText(/미확인/)).toHaveCount(0);
    await page.getByRole('button', { name: '예산 변경', exact: true }).click();
    await expect(page.getByRole('dialog', { name: '일정 편집' })).toBeVisible();
    await page.getByRole('button', { name: '취소', exact: true }).click();
    await page.getByRole('button', { name: '여행 상세 정보' }).click();
    await page.getByRole('button', { name: '선택 방문 편집' }).click();
    await expect(page.getByRole('dialog', { name: '여행 상세 정보' })).toBeHidden();
    await expect(page.getByRole('button', { name: '편집 완료' })).toBeVisible();
    await expect(page.getByRole('tab', { name: '2일차' })).toHaveAttribute('aria-selected', 'true');
  });

  test('안내 조사를 정리하고 식당 분류보다 실제 소개와 배정 시간을 우선한다', async ({ page }) => {
    const warnings = ["여행 전체 · '카페 라카이'은(는) 예약 확인, ‘강문가’이(가) 휴무, ‘중앙시장’을(를) 확인해 주세요."];
    await mockApis(page, { detail: { ...itinerary(warnings, PORK), steps: [
      { ...step(1, 1, 1, '12:00', '13:00', PORK), notes: null, placeNote: '식당' },
      { ...step(2, 1, 2, '17:00', '18:00', { ...GALBI, description: '생갈비와 감자 사리' }), notes: '식당' },
    ] } });
    await page.goto(`/app/trips/${ID}`);
    await expect(page.getByRole('region', { name: '여행 전체 확인 사항' })).toContainText(
      "'카페 라카이'는 예약 확인, ‘강문가’가 휴무, ‘중앙시장’을 확인해 주세요",
    );
    await expect(page.getByRole('tabpanel')).toContainText('점심 식사 · 1시간');
    await expect(page.getByRole('tabpanel')).toContainText('생갈비와 감자 사리');
  });

  test('오전으로 옮긴 식당은 배정 시각을 표시하고 아침 식사로 단정하지 않는다', async ({ page }) => {
    await mockApis(page, { detail: { ...itinerary([], PORK), steps: [
      { ...step(1, 1, 1, '09:30', '10:40', PORK), notes: null, placeNote: '국밥' },
    ] } });
    await page.goto('/app/trips/' + ID);
    const panel = page.getByRole('tabpanel');
    await expect(panel).toContainText('09:30');
    await expect(panel).toContainText('식사 · 1시간 10분');
    await expect(panel).not.toContainText(/아침 식사|점심 식사|저녁 식사/);
  });

  test('간식 방문과 식사 메뉴가 있는 장소를 구분해 표시한다', async ({ page }) => {
    const snack = { ...place(21, '시장 과자점', 'Bakery', 35.16, 129.16), facts: { regularMeal: false } };
    const restaurant = { ...PORK, facts: { regularMeal: true } };
    await mockApis(page, { detail: { ...itinerary([], PORK), steps: [
      step(1, 1, 1, '10:00', '10:30', snack), step(2, 1, 2, '12:00', '13:00', restaurant),
    ] } });
    await page.goto(`/app/trips/${ID}`);

    await expect(page.getByText('한 끼 식사는 별도 계획')).toBeVisible();
    await expect(page.getByText('식사 메뉴 있음')).toBeVisible();
  });

  test('예약 시각과 시설 안에 확보한 식사 시간을 구분해 표시한다', async ({ page }) => {
    const booking = {
      ...step(1, 1, 1, '10:00', '16:00',
        place(21, '해안 테마파크', 'Arts and Entertainment > Amusement Park', 35.16, 129.16)),
      fixed: true,
      reservation: { date: '2026-12-04', earliestStart: '10:00:00', latestStart: null, durationMinutes: 360 },
      mealBreaks: [{
        meal: 'LUNCH', setting: 'INSIDE_FACILITY', startTime: '12:10', endTime: '12:50',
        location: '해안 테마파크', costBasis: 'UNKNOWN',
      }],
    };
    await mockApis(page, { detail: { ...itinerary([], PORK), steps: [booking, step(2, 1, 2, '16:20', '17:00', PORK)] } });
    await page.goto(`/app/trips/${ID}`);

    await expect(page.getByText('고정 예약 10:00')).toBeVisible();
    await expect(page.getByText(/12:10–12:50 점심.*시설 안/)).toBeVisible();
    await page.getByRole('button', { name: '일정 더보기' }).click();
    await page.getByRole('button', { name: '일정 편집' }).click();
    await expect(page.getByRole('button', { name: '고정 예약은 삭제할 수 없어요' })).toBeDisabled();
  });

  test('판정 안내는 그날 탭에 보이고, 대안으로 바꾸면 해결되는 안내를 미리 알리고 사라진다', async ({ page }) => {
    await mockApis(page);
    await page.goto(`/app/trips/${ID}`);

    const tripNotice = page.getByRole('region', { name: '여행 전체 확인 사항' });
    const timeline = page.getByRole('region', { name: '여행 일정' });
    await expect(tripNotice.getByText(TRIP_NOTICE_TEXT)).toBeVisible();
    await expect(timeline).not.toContainText('점심과 저녁이 같은 종류예요');
    await page.getByRole('tab', { name: /2일차/ }).click();
    await expect(timeline.getByRole('tabpanel')).not.toContainText(TRIP_NOTICE_TEXT);
    await expect(page.getByText(TRIP_NOTICE_TEXT, { exact: true })).toHaveCount(1);
    const extra = page.getByRole('button', { name: '참고 1개' });
    await expect(extra).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByText(/점심과 저녁이 같은 종류예요/)).toBeHidden();
    await extra.click();
    await expect(page.getByText('점심과 저녁이 같은 종류예요(할매국밥·돼지국밥 본점) · 한 곳을 대안으로 바꿔 보세요')).toBeVisible();
    await expect(page.getByText(TRIP_NOTICE_TEXT)).toBeVisible();

    await page.locator('button', { hasText: /대안 1개/ }).click();
    await page.locator('button', { hasText: '해운대 암소갈비' }).click();
    const dialog = page.getByRole('dialog', { name: '방문 장소 변경' });
    await expect(dialog.getByText('미리보기에서 사라진 안내')).toBeVisible();
    await dialog.getByRole('button', { name: '바꾸기' }).click();

    await expect(timeline).not.toContainText('점심과 저녁이 같은 종류예요');
    await expect(extra).toHaveCount(0);
    await expect(tripNotice.getByText(TRIP_NOTICE_TEXT)).toHaveCount(1);
    await expect(timeline).not.toContainText('예정된 출발 시각');
    await page.getByRole('tab', { name: /1일차/ }).click();
    await expect(timeline.getByText(/예정된 출발 시각에 맞추기 어려워요/)).toBeVisible();
  });

  test('시각과 이동 시간은 저장된 그대로 보이고 추정 이동에는 약만 붙인다', async ({ page }) => {
    const visit = { ...step(1, 1, 1, '11:22', '12:32', PORK) };
    const booked = { ...step(2, 1, 2, '12:57', '14:15', place(21, '예약 공연장', 'Arts and Entertainment', 35.16, 129.16)),
      fixed: true, reservation: { date: '2026-12-04', earliestStart: '12:57:00', latestStart: null, durationMinutes: 78 },
      transportationMode: 'BUS', transportationDuration: 22, transportationDistance: 3, travelEstimated: true };
    const lodging = { ...step(3, 1, 3, '14:27', '23:59', place(22, '해안 호텔', 'Lodging > Hotel', 35.17, 129.17)),
      fixed: true, transportationMode: 'WALK', transportationDuration: 3, transportationDistance: 0.2, travelEstimated: true };
    await mockApis(page, { detail: { ...itinerary([], PORK), steps: [visit, booked, lodging] } });
    await page.goto(`/app/trips/${ID}`);

    const day = page.getByRole('tabpanel');
    for (const time of ['11:22', '12:32', '12:57', '14:15', '14:27', '23:59']) {
      await expect(day.getByText(time, { exact: true })).toBeVisible();
    }
    await expect(day.getByText(/대중교통 약 22분/)).toBeVisible();
    await expect(day.getByText(/도보 약 3분/)).toBeVisible();
    await expect(page.getByText('이동 약 25분')).toBeVisible();
  });

  test('추정 이동에 약을 붙이고 확인이 필요한 시간표를 안내한다', async ({ page }) => {
    await mockApis(page);
    await page.goto(`/app/trips/${ID}`);

    await expect(page.getByText(/대중교통 약 12분 · /).first()).toBeVisible();
    // 근거 없이 저장된 버스 구간도 하루 합계와 구간이 같이 "약"이다.
    await expect(page.getByText(/이동 약 /)).toBeVisible();
    await expect(page.getByRole('tabpanel').getByText('시간표 확인 필요')).toBeVisible();
    await expect(page.getByRole('tabpanel')).not.toContainText(/경로 데이터 미지원|도로·보행망 계산/);
  });

  for (const { confidence, complete, solid, title } of [
    { confidence: 'ESTIMATED', complete: true, solid: false, title: '추정 신뢰도' },
    { confidence: 'GTFS_SCHEDULE', complete: true, solid: true, title: '확인된 복합 경로' },
    { confidence: 'GTFS_SCHEDULE', complete: false, solid: false, title: '일부 형상 미확인' },
  ]) {
    test(`GTFS 교통의 카드 표시와 지도 경로선 · ${title}`, async ({ page }) => {
      const detail = itinerary([], PORK);
      const steps = detail.steps as Json[];
      steps[1] = {
        ...steps[1],
        travelEstimated: false,
        transportationRoute: {
          basis: 'GTFS_SCHEDULE',
          confidence,
          status: 'FOUND',
          unreachable: false,
          fromPlaceId: 11,
          toPlaceId: 12,
          legs: [
            { mode: 'WALK', minutes: 3, polyline6: 'o||`bA_shjuFgpAgiB' },
            { mode: 'BUS', line: '테스트 노선', departAt: '2026-12-04T11:48:00+09:00',
              minutes: 9, polyline6: complete ? 'wm_abAg}kjuFwgDgpA' : null },
          ],
        },
      };
      await mockApis(page, { detail });
      await page.goto(`/app/trips/${ID}`);

      const day = page.getByRole('tabpanel');
      await expect(day.getByText(confidence === 'ESTIMATED' ? /버스 약 12분/ : /버스 12분/)).toBeVisible();
      await expect(day.getByText('시간표 확인 필요')).toHaveCount(confidence === 'ESTIMATED' ? 1 : 0);
      await expect(day).not.toContainText(/경로 데이터 미지원|도로·보행망 계산/);
      await day.getByRole('button', { name: '버스 경로 자세히 보기' }).click();
      await expect(day.getByText(/버스 테스트 노선/)).toBeVisible();
      await expect(day.getByText(/11:48/)).toHaveCount(confidence === 'ESTIMATED' ? 0 : 1);
      await day.getByRole('button', { name: '버스 경로 접기' }).click();
      await expect(day.getByText(/버스 테스트 노선/)).toHaveCount(0);

      const map = page.getByRole('region', { name: '여행 지도' });
      // 같은 레이어 안의 방향 화살표를 제외하고 툴팁이 달린 경로선만 센다.
      const paths = map.locator('.leaflet-overlay-pane path.leaflet-interactive');
      await expect(paths).toHaveCount(solid ? 2 : 1);
      await expect(paths.and(map.locator('[stroke-dasharray="5 7"]'))).toHaveCount(solid ? 0 : 1);

      const point = await paths.first().evaluate((element, solid) => {
        const path = element as SVGPathElement;
        const length = path.getTotalLength();
        const offset = solid ? length / 2 : Math.floor(length / 24) * 12 + 2;
        const point = path.getPointAtLength(offset).matrixTransform(path.getScreenCTM()!);
        return { x: point.x, y: point.y };
      }, solid);
      await page.mouse.move(point.x, point.y);
      const tooltip = map.locator('.leaflet-tooltip');
      await expect(tooltip).not.toContainText(/경로|예상|미확인/);
      await expect(tooltip).toContainText(solid ? /\d분/ : '약 12분');
    });
  }

  test('출발 비용과 시설 왕복 비용을 표시하고 확인하지 못한 출발 시각은 숨긴다', async ({ page }) => {
    const detail = itinerary([], PORK);
    const steps = detail.steps as Json[];
    steps[0] = { ...steps[0], transportationMode: 'BUS', transportationDuration: 9,
      transportationDistance: 2, transportationCost: 4500, travelEstimated: true,
      transportationRoute: { confidence: 'ESTIMATED', basis: 'UNVERIFIED_SCHEDULE',
        status: 'FOUND', unreachable: false, legs: [{ mode: 'BUS', line: '테스트 노선', from: '부산역',
          departAt: '2026-12-04T08:17:00+09:00', minutes: 9 }] } };
    steps[1] = { ...steps[1], transportationCost: 3500,
      transportationRoute: { status: 'NOT_COVERED', legs: [], unreachable: false } };
    steps[3] = { ...steps[3], transportationMode: 'TRAIN', travelEstimated: false,
      transportationRoute: { confidence: 'OFFICIAL_SCHEDULE', status: 'FOUND',
        unreachable: false, legs: [{ mode: 'RAIL', line: '확인 노선',
          departAt: '2026-12-05T15:13:00+09:00', minutes: 12 }] } };
    detail.costSummary = { total: 10000, transportCost: 10000, complete: false,
      transportConfirmed: false, unknownTransportLegs: 0, days: [{ dayNumber: 1, transportCost: 10000, unknownTransportLegs: 0 }],
      excludes: [], accessFares: [{ dayNumber: 1, placeId: 11, mode: 'GONDOLA',
        fare: { units: 2, totalWon: 2000, currency: 'KRW' } }] };
    await mockApis(page, { detail });
    await page.goto(`/app/trips/${ID}`);

    const day = page.getByRole('tabpanel');
    await expect(page.getByText('교통비 약 10,000원')).toBeVisible();
    await expect(page.getByText(/곤돌라 왕복 성인 2명 기준 약 2,000원 포함/).last()).toBeVisible();
    await expect(day.getByText('부산역에서 출발')).toBeVisible();
    await expect(day.getByText('숙소에서 출발')).toHaveCount(0);
    await expect(day.getByText('요금 약 4,500원')).toBeVisible();
    await expect(day.getByText('요금 약 3,500원')).toBeVisible();
    await expect(day.getByText('시간표 확인 필요').first()).toBeVisible();
    await expect(day).not.toContainText(/경로 데이터 미지원|도로·보행망 계산/);

    await day.getByRole('button', { name: '버스 경로 자세히 보기' }).click();
    await expect(day.getByText(/버스 테스트 노선/)).toBeVisible();
    await expect(day.getByText(/08:17/)).toHaveCount(0);

    await page.getByRole('tab', { name: /2일차/ }).click();
    await expect(day.getByText(/열차 12분/)).toBeVisible();
    await day.getByRole('button', { name: '열차 경로 자세히 보기' }).click();
    await expect(day.getByText(/15:13.*확인 노선/)).toBeVisible();
  });

  test('확인 화면은 기준 미달 생성 수를 함께 보이고, 한도에 닿으면 풀리는 시각을 알리며 만들기를 막는다', async ({ page }) => {
    await mockApis(page);
    await mockReviewChat(page);
    await mockQuota(page, 1);
    await page.goto('/app/trips/new');
    await expect(page.getByText(/기준 미달 1회\(3회면 24시간 멈춤\)/)).toBeVisible();
    await expect(page.getByRole('button', { name: '일정 만들기', exact: true })).toBeEnabled();

    await page.unroute('**/api/proxy/itineraries/generation-quota');
    await mockQuota(page, 3);
    await page.reload();
    await expect(page.getByText(/잠시 멈췄어요 · 11월 15일 14:07 이후 가능/).first()).toBeVisible();
    await expect(page.getByRole('button', { name: '일정 만들기', exact: true })).toBeDisabled();
  });

  test('관문 거부로 미차감 한도에 닿으면 생성 실패 화면에서 다시 시도를 막는다', async ({ page }) => {
    await mockApis(page);
    await mockQuota(page, 3);
    await openRejectedGeneration(page);

    await expect(page.getByRole('button', { name: '확인' })).toBeVisible();
    await mockReviewChat(page);
    await page.getByRole('button', { name: '조건 수정' }).click();
    await expect(page.getByRole('button', { name: '일정 만들기', exact: true })).toBeDisabled();
  });

  test('관문 거부여도 한도가 남아 있으면 다시 시도할 수 있다', async ({ page }) => {
    await mockApis(page);
    await mockQuota(page, 1);
    await openRejectedGeneration(page);

    await expect(page.getByRole('button', { name: '조건 수정' })).toBeVisible();
  });

  test('여행일 운행 미확인은 저장 결과 대신 조건부 검토안으로 표시한다', async ({ page }) => {
    await mockApis(page);
    await mockQuota(page, 1);
    await mockReviewChat(page);
    await openRejectedGeneration(page, true);

    await expect(page.getByText('교통 확인이 필요한 검토안')).toBeVisible();
    await expect(page.getByRole('list', { name: '확인이 필요한 이동' })).toBeVisible();
    await expect(page.getByText('계획상 도착 08:20 · 출발편 수속 마감 09:00')).toBeVisible();
    await expect(page.getByText(/생성 횟수는 차감되지 않았어요/)).toBeVisible();
    await page.getByRole('button', { name: '조건 수정' }).click();
    await expect(page).toHaveURL(/\/app\/trips\/new/);
  });
});

test('부산 참고 두 건을 함께 접고 펼치며 전체 표시는 한 번만 쓴다', async ({ page }) => {
  const cafe = "요청하신 활동 '카페 가기'의 방문 조건을 충족하지 못했어요";
  const dinner = "장소 정보를 확인하지 못해 '저녁 먹기'를 일정에 넣지 못했어요";
  await mockApis(page, { detail: itinerary([cafe, dinner, '여행 전체 · ' + cafe + '.', '2일차 예약을 확인해 주세요.'], PORK) });
  await page.goto('/app/trips/' + ID);
  const toggle = page.getByRole('button', { name: '참고 2개' });
  const notes = page.getByRole('complementary', { name: '일정 참고 사항' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText(cafe)).toBeHidden();
  await toggle.click();
  await expect(notes.getByText('전체', { exact: true })).toHaveCount(1);
  await expect(page.getByText(cafe)).toBeVisible();
  await expect(page.getByText(dinner)).toBeVisible();
  await toggle.click();
  await expect(page.getByText(cafe)).toBeHidden();
  await expect(page.getByText(dinner)).toBeHidden();
  await toggle.click();
  await page.getByRole('tab', { name: /2일차/ }).click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText('예약을 확인해 주세요')).toBeVisible();
});

test('빈 상담과 충돌하면 자동 복사·삭제 없이 안내하고 현재 일정에 남을 수 있다', async ({ page }) => {
  await mockApis(page);
  await mockQuota(page, 0);
  const methods: string[] = [];
  await page.route('**/api/proxy/trip-chats/**', route => {
    methods.push(route.request().method());
    if (route.request().url().includes('/from-itinerary/')) {
      return route.fulfill({ status: 409, json: { success: false, error: { code: 'PLANNING_009', message: '상담 충돌' } } });
    }
    return route.fulfill(ok({
      id: reviewId, status: 'ASKING', question: { slot: 'CITY', kind: 'BASE' },
      history: [], summary: { rows: [], fixes: [], ready: false }, pending: null, lastExchange: null, back: null,
    }));
  });
  await page.goto('/app/trips/' + ID);
  await page.getByRole('button', { name: '일정 더보기' }).click();
  await page.getByRole('button', { name: '대화로 새 일정 만들기' }).click();
  await expect(page.getByRole('button', { name: '입력 화면 열기' })).toBeVisible();
  await page.getByRole('button', { name: '일정에 머물기' }).click();
  await expect(page).toHaveURL('/app/trips/' + ID);
  expect(methods).toEqual(['POST', 'GET']);
});

test('진행 중인 대화 충돌에서 일정에 머물거나 기존 대화를 이어간다', async ({ page }) => {
  await mockApis(page);
  await mockReviewChat(page);
  await mockQuota(page, 0);
  await page.route('**/api/proxy/trip-chats/from-itinerary/*', route => route.fulfill({
    status: 409, json: { success: false, error: { code: 'PLANNING_009', message: '진행 중인 다른 상담을 먼저 마쳐 주세요.' } },
  }));
  await page.goto('/app/trips/' + ID);
  const start = async () => {
    await page.getByRole('button', { name: '일정 더보기' }).click();
    await page.getByRole('button', { name: '대화로 새 일정 만들기' }).click();
  };
  await start();
  await page.getByRole('button', { name: '일정에 머물기' }).click();
  await start();
  await page.getByRole('button', { name: '대화 이어가기' }).click();
  await expect(page.getByRole('button', { name: '일정 만들기', exact: true })).toBeVisible();
});

test('생성 간격 제한이 풀리면 새로고침 없이 다시 확인한다', async ({ page }) => {
  await mockApis(page);
  await mockReviewChat(page);
  let calls = 0;
  await page.route('**/api/proxy/itineraries/generation-quota', route => route.fulfill(ok({
    guest: false, used: 0, remaining: null, limit: null, blockedUntil: null,
    nextAllowedAt: ++calls === 1 ? new Date(Date.now() + 1800).toISOString() : null,
  })));
  await page.goto('/app/trips/new');
  const create = page.getByRole('button', { name: '일정 만들기', exact: true });
  await expect(page.getByText(/부터 다시 만들 수 있어요/).first()).toBeVisible();
  await expect(create).toBeDisabled();
  await expect(create).toBeEnabled();
  expect(calls).toBe(2);
});

test('종일 운영시간의 확인 여부를 구분한다', async ({ page }) => {
  const detail = itinerary([], PORK);
  const steps = detail.steps as Json[];
  for (const i of [0, 1]) steps[i].place = { ...steps[i].place as Json, openingHours: '00:00~24:00', hoursConfirmed: i === 1 };
  await mockApis(page, { detail });
  await page.goto('/app/trips/' + ID);
  await expect(page.getByText('00:00~24:00 (확인 필요)')).toBeVisible();
  await expect(page.getByText('24시간 운영')).toBeVisible();
});
