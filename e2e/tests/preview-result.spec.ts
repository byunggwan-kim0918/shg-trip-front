import { expect, test, type Page } from '@playwright/test';

// 로컬 예시 전용. 실제 서버에서 편집/확정/삭제를 실행하지 않는다.
const preview = process.env.E2E_BASE_URL === 'http://127.0.0.1:4193'
  ? 'http://127.0.0.1:4193' : 'http://127.0.0.1:4191';
test.skip(process.env.E2E_BASE_URL !== preview, 'npm run preview:trip 전용');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const more = async (page: Page, name: string) => {
  await button(page, '일정 더보기').click();
  await button(page, name).click();
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async (text: string) => {
        if (sessionStorage.rejectCopy) throw new Error('클립보드 차단');
        sessionStorage.localCopy = text;
      },
    } });
  });
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto('/preview/result/light?city=강릉');
  await expect(page).toHaveURL(preview + '/app/trips/9001');
  expect((await page.context().cookies()).some(c => c.name === 'shgPreview')).toBe(true);
  await expect(page.locator('.shg-step-marker')).toHaveCount(5);
});

test('더보기를 열어도 여행 정보와 메뉴가 겹치지 않고 초점과 펼침 상태가 유지된다', async ({ page }) => {
  await button(page, '여행 정보 펼치기').click();
  for (const width of [1600, 1280, 1024]) {
    await page.setViewportSize({ width, height: 768 });
    const moreButton = button(page, '일정 더보기');
    await moreButton.click();
    const summary = page.locator('[data-trip-info]');
    const menu = page.locator('[data-trip-menu]');
    await expect(summary.locator('h1')).toBeVisible();
    await expect(menu).toBeVisible();
    const a = (await summary.boundingBox())!;
    const b = (await menu.boundingBox())!;
    expect(a.x + a.width <= b.x || a.y + a.height <= b.y).toBeTruthy();
    await page.keyboard.press('Escape');
    await expect(moreButton).toBeFocused();
    await expect(button(page, '여행 정보 접기')).toBeVisible();
  }
  await button(page, '여행 상세 정보').click();
  await expect(page.getByRole('dialog')).toContainText('강릉');
  await expect(page.getByRole('dialog')).toContainText('비용');
});

test('검색 반경 변경은 같은 날 새 검색에도 적용하고 다른 날에는 초기화한다', async ({ page }) => {
  await button(page, '일정 편집').click();
  const field = page.getByLabel('넣을 장소 이름');
  await field.fill('없는장소1');
  await button(page, '찾기').click();
  await button(page, '30km까지 넓혀 찾기').click();
  await expect(page.getByText(/30km 안에 검색 결과/)).toBeVisible();
  await field.fill('없는장소2');
  await button(page, '찾기').click();
  await expect(page.getByText(/30km 안에 검색 결과/)).toBeVisible();
  await button(page, '검색 범위 30km · 10km로 줄이기').click();
  await expect(page.getByText(/10km 안에 검색 결과/)).toBeVisible();
  await button(page, '30km까지 넓혀 찾기').click();
  await expect(page.getByText(/30km 안에 검색 결과/)).toBeVisible();
  await page.getByRole('tab').nth(1).click();
  await expect(field).toHaveValue('');
  await expect(page.getByText(/검색 범위 30km/)).toHaveCount(0);
});

test('장소를 추가하고 되돌린 뒤에도 긴 여유 시간은 편집 전후에 같다', async ({ page }) => {
  await page.goto('/preview/result/light?city=경주');
  const gap = page.getByText(/다음 일정까지 여유 시간/);
  await expect(gap).toHaveText('다음 일정까지 여유 시간 약 4시간 20분');
  await button(page, '일정 편집').click();
  await page.getByLabel('넣을 장소 이름').fill('경주콩나물국밥');
  await button(page, '찾기').click();
  await button(page, '넣기').first().click();
  await button(page, '되돌리기').click();
  await expect(button(page, '되돌리기')).toBeHidden();
  await expect(gap).toHaveText('다음 일정까지 여유 시간 약 4시간 20분');
  await button(page, '편집 완료').click();
  await expect(gap).toHaveText('다음 일정까지 여유 시간 약 4시간 20분');
});

test('공개 부산 코스에서 모든 핀을 가리지 않고 키보드와 클릭으로 같은 장소를 연다', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/trips/busan/1night-2days-romance');
  const pins = page.locator('.shg-step-marker');
  await expect(pins).toHaveCount(9);
  await pins.first().scrollIntoViewIfNeeded();
  await expect.poll(() => pins.evaluateAll(nodes => nodes.every(pin => {
    const rect = pin.getBoundingClientRect();
    return pin.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
  }))).toBeTruthy();
  const first = page.getByRole('button', { name: '1일차 1번 신해운대역' });
  const popup = page.locator('.leaflet-popup');
  for (const key of ['Enter', 'Space', null]) {
    if (key) await first.press(key);
    else await first.click();
    await expect(popup).toContainText('신해운대역');
    await expect(first).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(popup).toHaveCount(0);
    await expect(first).toHaveAttribute('aria-pressed', 'false');
  }
});

test('장소별 일정 선택, 핀, 팝업, 사진, 지도 확대와 복귀', async ({ page }) => {
  await expect(button(page, '여행 정보 펼치기')).toContainText('강릉· 1박 2일');
  await button(page, '여행 정보 펼치기').click();
  await button(page, '여행 정보 접기').click();
  await button(page, '여행 정보 펼치기').click();
  await button(page, '여행 상세 정보').click();
  await button(page, '여행 상세 정보 닫기').click();
  const pins = page.locator('.shg-step-marker');
  const cards = page.locator('[data-step-id]');
  for (const [day, count] of [5, 3].entries()) {
    await page.getByRole('tab').nth(day).click();
    await expect(pins).toHaveCount(count);
    for (let i = 0; i < count; i++) {
      const card = cards.nth(i);
      const place = card.locator('h3 button');
      const name = await place.innerText();
      await place.click();
      await expect(place).toHaveAttribute('aria-pressed', 'true');
      const pin = page.locator('.shg-step-marker[title^="' + (i + 1) + '번 "]');
      await expect(pin).toHaveAttribute('title', (i + 1) + '번 ' + name);
      await pin.click();
      await expect(page.getByRole('region', { name: '지도에서 선택한 장소' })).toContainText(name);
      await button(page, '장소 정보 닫기').click();
      await expect(page.getByRole('region', { name: '지도에서 선택한 장소' })).toHaveCount(0);
      await page.getByRole('button', { name: /^\d+일차 경로$/ }).click();
      await card.getByRole('button', { name: /사진 (확인|보기)/ }).click();
      await button(page, '사진 닫기').click();
    }
  }
  await page.locator('.leaflet-control-zoom-in').click();
  await page.locator('.leaflet-control-zoom-out').click();
  await page.getByRole('button', { name: /^\d+일차 경로$/ }).click();
  await page.getByRole('tab').first().click();
  await expect(pins).toHaveCount(5);
  // 밀집된 구간에서도 경로 화살표는 방문 순서 핀보다 뒤에 표시한다.
  await expect(page.locator('.leaflet-overlay-pane .shg-route-arrow').first()).toBeVisible();
  await expect(page.locator('.leaflet-marker-pane .shg-route-arrow')).toHaveCount(0);
});

test('제목·태그·예산 수정과 공유, 확정, 삭제는 로컬 사본에만 반영된다', async ({ page }) => {
  const edit = '제목·태그 편집 및 예산 변경';
  await more(page, edit);
  await button(page, '취소').click();
  await more(page, edit);
  const title = '강릉 해변 산책';
  await page.getByPlaceholder('여행 제목').fill(title);
  await page.getByPlaceholder('태그 입력 후 Enter').fill('겨울');
  await button(page, '태그 추가').click();
  await button(page, '겨울 삭제').click();
  await page.getByPlaceholder('태그 입력 후 Enter').fill('바닷가');
  await button(page, '태그 추가').click();
  await page.getByLabel('일행 전체 예산').fill('250000');
  await button(page, '저장').click();
  await expect(page.locator('h1')).toHaveText(title);
  await button(page, '여행 정보 펼치기').click();
  await button(page, '여행 상세 정보').click();
  await expect(page.getByRole('dialog')).toContainText('바닷가');
  await button(page, '여행 상세 정보 닫기').click();
  await button(page, '공유').click();
  await expect.poll(() => page.evaluate(() => sessionStorage.localCopy)).toContain('/shared/preview-');
  const link = await page.evaluate(() => sessionStorage.localCopy);
  const shared = await page.context().newPage();
  await shared.goto(link);
  await expect(shared.locator('h1')).toHaveText(title);
  await expect(button(shared, '일정 더보기')).toHaveCount(0);
  await shared.setViewportSize({ width: 390, height: 750 });
  await button(shared, '지도').click();
  await shared.getByRole('tab').nth(1).click();
  await expect(shared.locator('.shg-step-marker')).toHaveCount(3);
  await button(shared, '일정').click();
  await button(shared, '여행 정보').click();
  await expect(shared.getByRole('dialog')).toContainText(title);
  await button(shared, '여행 상세 정보 닫기').click();
  await shared.getByRole('link', { name: '나도 만들기' }).click();
  await expect(shared).toHaveURL(preview + '/');
  await shared.close();
  await button(page, '일정 확정').click();
  await expect(button(page, '확정')).toHaveCSS('background-color', 'rgb(37, 77, 120)');
  await button(page, '취소').click();
  await button(page, '일정 확정').click();
  await button(page, '확정').click();
  await expect(page.getByText('확정됨', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator('h1')).toHaveText(title);
  await expect(page.getByText('확정됨', { exact: true })).toBeVisible();
  await more(page, '일정 삭제');
  await button(page, '취소').click();
  await more(page, '일정 삭제');
  await button(page, '삭제').click();
  await expect(page).toHaveURL(preview + '/app/trips');
  await expect(page.getByText(title)).toHaveCount(0);
  expect((await page.request.get(link.replace('/shared/', '/api/shared/'))).status()).toBe(404);
});

test('순서 변경, 다른 날로 옮기기, 장소 검색·추가·삭제, 편집 완료', async ({ page }) => {
  const cards = page.locator('[data-step-id]');
  await button(page, '일정 편집').click();
  const handle = button(page, '드래그로 순서 변경').first();
  await handle.focus();
  await handle.press('Space');
  await expect(handle).toHaveAttribute('aria-pressed', 'true');
  await handle.press('ArrowDown');
  await expect(page.getByText(/2번째 자리 위에 있어요/)).toBeAttached();
  const reordered = page.waitForResponse(r => new URL(r.url()).pathname.endsWith('/steps/reorder'));
  await handle.press('Space');
  expect((await reordered).ok()).toBe(true);
  await expect(cards.first()).toContainText('초당한솔순두부');
  await page.getByLabel('다른 날로 옮기기').first().selectOption('2');
  await expect(page.getByRole('tab').nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(cards.last()).toContainText('초당한솔순두부');
  await page.getByRole('tab').first().click();
  await page.getByLabel('넣을 장소 이름').fill('월화거리');
  await button(page, '찾기').click();
  await button(page, '넣기').click();
  await expect(cards.last()).toContainText('강릉 월화거리');
  await expect(page.getByText('1일차 5번째 · 강릉 월화거리 저장됨')).toBeVisible();
  await button(page, '장소 삭제').last().click();
  await expect(page.getByRole('dialog')).toContainText('다른 변경을 저장하거나 화면을 벗어나면 되돌릴 수 없어요');
  await button(page, '취소').click();
  await button(page, '장소 삭제').last().click();
  await button(page, '삭제').click();
  await expect(cards).toHaveCount(4);
  await more(page, '일정 확정');
  await expect(page.getByRole('dialog')).toContainText('확정은 취소할 수 없습니다');
  await button(page, '취소').click();
  await button(page, '편집 완료').click();
  await expect(page.locator('.shg-step-marker')).toHaveCount(4);
});

test('모바일 더보기, 공유 복사 실패와 재시도, 대화로 이동', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await button(page, '지도').click();
  await more(page, '일정 편집');
  await button(page, '편집 완료').click();
  await page.evaluate(() => { sessionStorage.rejectCopy = 'true'; });
  await more(page, '공유');
  await button(page, '공유 링크 닫기').click();
  await more(page, '공유');
  await expect(button(page, '링크 복사')).toBeVisible();
  await page.evaluate(() => { sessionStorage.removeItem('rejectCopy'); });
  await button(page, '링크 복사').click();
  await expect.poll(() => page.evaluate(() => sessionStorage.localCopy)).toContain('/shared/preview-');
  await more(page, '대화로 새 일정 만들기');
  await expect(page).toHaveURL(preview + '/app/trips/new');
  await expect(page.getByRole('main')).toContainText('강릉');
});

test('점심 대안 확인·취소와 교체, 좁은 화면에서도 전체 장소명 표시', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 690 });
  await button(page, '대안 2개').click();
  for (const [name, action] of [['400년집 초당순두부', '취소'], ['그옛날 초당순두부', '바꾸기']]) {
    const option = page.getByRole('button', { name: new RegExp(name) });
    await option.click();
    const dialog = page.getByRole('dialog', { name: '방문 장소 변경' });
    await expect(dialog).toContainText(name);
    await expect(dialog).toContainText('변동 없음');
    await expect(dialog).toContainText('11:30');
    await expect(button(page, '바꾸기')).toHaveCSS('background-color', 'rgb(37, 77, 120)');
    await button(page, action).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  await expect(page.locator('[data-step-id="2"] h3')).toHaveText('그옛날 초당순두부');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await button(page, '지도').click();
  const pin = page.locator('.shg-step-marker[title="2번 그옛날 초당순두부"]');
  await pin.click();
  await expect(page.getByRole('region', { name: '지도에서 선택한 장소' })).toContainText('그옛날 초당순두부');
  await button(page, '장소 정보 닫기').click();
  await button(page, '일정').click();
  await expect(button(page, '그옛날 초당순두부')).toHaveAttribute('aria-pressed', 'true');
});

test('태블릿에서 지도 폭에 맞게 상단 양끝을 정렬하고 보기 전환 시 유지한다', async ({ page }) => {
  const home = page.getByRole('link', { name: '내 여행 홈으로 이동' });
  const switcher = page.getByRole('button', { name: /강릉.*여행 전환/ });
  const actions = page.locator('[data-trip-actions]');
  const views = page.getByRole('group', { name: '일정·지도 보기' });
  const days = page.getByRole('tablist', { name: '여행 날짜' });
  const map = page.getByRole('region', { name: '여행 지도' });
  for (const width of [744, 768, 820, 995, 1023]) {
    await page.setViewportSize({ width, height: 812 });
    const before = await Promise.all([home.boundingBox(), switcher.boundingBox(), actions.boundingBox(), views.boundingBox()]);
    await button(page, '지도').click();
    await expect(map).toBeVisible();
    const [trigger, menu, toggle, tabs, frame] = await Promise.all([switcher, actions, views, days, map].map(async el => (await el.boundingBox())!));
    const logo = (await home.locator('span').boundingBox())!;
    expect(logo.x - frame.x).toBeLessThanOrEqual(26);
    expect(logo.x + logo.width).toBeLessThanOrEqual(trigger.x);
    expect(trigger.x + trigger.width).toBeLessThanOrEqual(menu.x);
    expect(Math.abs(logo.x - tabs.x)).toBeLessThanOrEqual(2);
    expect(frame.x + frame.width - menu.x - menu.width).toBeLessThanOrEqual(24);
    expect(toggle.x + toggle.width).toBeCloseTo(menu.x + menu.width, 0);
    expect(toggle.y + toggle.height).toBeLessThanOrEqual(frame.y);
    expect([(await home.boundingBox())!.x, trigger.x, menu.x, toggle.x]).toEqual(before.map(rect => rect!.x));
    await button(page, '일정').click();
  }
});

test('좁은 화면에서 부산 일정과 지도 전환, 가까운 핀도 각각 선택', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/preview/result/dark?city=부산');
  const pins = page.locator('.shg-step-marker');
  await expect(pins).toHaveCount(6);
  await expect(page.locator('.leaflet-tooltip-pane span:visible')).toHaveCount(0);
  await button(page, '지도').click();
  for (let i = 0; i < 6; i++) {
    const pin = page.locator('.shg-step-marker[title^="' + (i + 1) + '번 "]');
    const title = await pin.getAttribute('title');
    await pin.click();
    await expect(page.getByRole('region', { name: '지도에서 선택한 장소' })).toContainText(title!.slice(3));
    await button(page, '장소 정보 닫기').click();
    await expect(page.getByRole('region', { name: '지도에서 선택한 장소' })).toHaveCount(0);
    await page.getByRole('button', { name: /^\d+일차 경로$/ }).click();
  }
  await button(page, '일정').click();
  await expect(page.locator('.leaflet-tooltip-pane span:visible')).toHaveCount(0);
});

test('연속 확대·축소 중에도 장소명이 핀을 따라가고 멈춘 뒤 선택할 수 있다', async ({ page }) => {
  await page.goto('/preview/result/light?city=경주');
  const pin = page.getByTitle('3번 용문각', { exact: true });
  const label = page.locator('.leaflet-tooltip-pane').getByText('용문각', { exact: true });
  await expect(label).toBeVisible();
  const start = await pin.boundingBox();
  for (const direction of ['out', 'in', 'out', 'in']) {
    const observations = await page.evaluate(async direction => {
      const map = document.querySelector('.leaflet-container')!;
      const target = map.querySelector<HTMLElement>('.shg-step-marker[title="3번 용문각"]')!;
      const name = Array.from(map.querySelectorAll<HTMLElement>('.leaflet-tooltip-pane span'))
        .find(el => el.textContent === '용문각')!;
      const frames = [];
      map.querySelector<HTMLElement>('.leaflet-control-zoom-' + direction)!.click();
      do {
        await new Promise(requestAnimationFrame);
        const a = target.getBoundingClientRect();
        const b = name.getBoundingClientRect();
        const style = getComputedStyle(name);
        frames.push({
          visible: style.visibility === 'visible' && Number(style.opacity) > 0,
          distance: Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2),
        });
      } while (map.querySelector('.leaflet-zoom-anim'));
      return frames;
    }, direction);
    expect(observations.length).toBeGreaterThan(1);
    expect(observations.every(frame => frame.visible)).toBe(true);
    const distances = observations.map(frame => frame.distance);
    expect(Math.max(...distances) - Math.min(...distances)).toBeLessThan(2);
  }
  expect(await pin.boundingBox()).toEqual(start);
  await label.click();
  await expect(page.getByRole('region', { name: '지도에서 선택한 장소' })).toContainText('용문각');
});

test('모바일 지도는 탭을 열 때 지형을 요청하고 배경 응답 전에도 핀 선택이 가능하다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  await page.route('https://tiles.openfreemap.org/styles/**', async route => {
    await hold;
    await route.fulfill({ json: { version: 8, sources: {}, layers: [{ id: 'land', type: 'background' }] } });
  });
  const canvas = page.locator('.maplibregl-canvas');
  try {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.shg-step-marker')).toHaveCount(5);
    await expect(canvas).toHaveCount(0);
    await button(page, '지도').click();
    await expect(canvas).toBeVisible();
    await page.locator('.shg-step-marker[title="1번 강문해변"]').click();
    await expect(page.getByRole('region', { name: '지도에서 선택한 장소' })).toContainText('강문해변');
    await expect(page.getByText('배경 지도 불러오는 중…')).toBeVisible();
  } finally {
    release();
  }
  await expect(page.getByText('배경 지도 불러오는 중…')).toHaveCount(0);
  await expect(page.getByRole('region', { name: '지도에서 선택한 장소' })).toContainText('강문해변');
  const initial = await canvas.elementHandle();
  await button(page, '일정').click();
  await button(page, '지도').click();
  await expect(canvas).toBeVisible();
  expect(await canvas.evaluate((current, first) => current === first, initial)).toBe(true);
});

test('지도 지명과 번호로 선택·해제, 빈 곳과 전체 경로로 닫기', async ({ page }) => {
  const label = page.locator('.leaflet-tooltip-pane').getByText('강문해변', { exact: true });
  const pin = page.locator('.shg-step-marker[title="1번 강문해변"]');
  const popup = page.getByRole('region', { name: '지도에서 선택한 장소' });
  await label.click();
  await expect(popup).toContainText('강문해변');
  await expect(button(page, '강문해변')).toHaveAttribute('aria-pressed', 'true');
  await pin.click();
  await expect(popup).toHaveCount(0);
  await pin.click();
  await expect(popup).toContainText('강문해변');
  await page.locator('.leaflet-container').click({ position: { x: 36, y: 300 } });
  await expect(popup).toHaveCount(0);
  await pin.click();
  await expect(popup).toContainText('강문해변');
  await page.locator('.shg-step-marker[title^="2번 "]').click();
  await expect(popup).toHaveCount(1);
  await expect(popup).toContainText('초당한솔순두부');
  await page.getByRole('button', { name: /^\d+일차 경로$/ }).click();
  await expect(popup).toHaveCount(0);
});

test.describe('모바일 편집', () => {
  test.use({ hasTouch: true });

  for (const [width, height] of [[844, 390], [667, 375], [568, 320], [480, 336]]) {
    test(`가로 화면에서 처음 누른 핀의 상세 정보가 열린다 ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await button(page, '지도').tap();
      await expect(button(page, '일정')).toBeInViewport({ ratio: 1 });
      await expect.poll(async () => {
        const actions = await page.locator('[data-trip-actions]').boundingBox();
        return !!actions && (actions.y >= 0 || actions.y + actions.height <= 0);
      }).toBe(true);
      const pin = page.locator('.shg-step-marker[title^="2번 "]');
      await expect(pin).toBeInViewport();
      await pin.tap();
      const detail = page.getByRole('region', { name: '지도에서 선택한 장소' });
      await expect(detail).toContainText('초당한솔순두부');
      await expect(detail).toBeInViewport({ ratio: 1 });
      await expect(button(page, '다음 장소')).toBeInViewport({ ratio: 1 });
      await button(page, '대안 보기').tap();
      await expect(page.getByText('이 시간대 대안')).toBeVisible();
    });
  }

  test('좁은 일정에서도 비용·주소·대안이 한 줄에 정렬되고 편집 버튼의 높이가 맞는다', async ({ page }) => {
    const toggle = button(page, '대안 2개');
    for (const width of [320, 390, 423, 424, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 844 });
      await expect(toggle).toBeVisible();
      const row = await toggle.evaluate(el => [...el.parentElement!.children].map(item => {
        const { top, height } = item.getBoundingClientRect();
        const { fontSize, lineHeight } = getComputedStyle(item);
        return { center: top + height / 2, fontSize, lineHeight, height };
      }));
      expect(row).toHaveLength(3);
      const centers = row.map(item => item.center);
      expect(Math.max(...centers) - Math.min(...centers), width + 'px').toBeLessThan(1);
      expect(new Set(row.map(item => item.fontSize + '/' + item.lineHeight)).size).toBe(1);
      expect(row[2].height).toBeGreaterThanOrEqual(44);
    }
    await page.setViewportSize({ width: 320, height: 568 });
    await more(page, '일정 편집');
    const search = page.getByLabel('넣을 장소 이름');
    await expect(search).toBeVisible();
    const height = (await search.boundingBox())!.height;
    expect(height).toBeGreaterThanOrEqual(44);
    expect((await button(page, '찾기').boundingBox())!.height).toBe(height);
  });

  test('터치로 순서를 변경한 뒤 재조회해도 저장된 순서가 유지된다', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Chromium 터치 이벤트 전용');
    await page.setViewportSize({ width: 390, height: 844 });
    await more(page, '일정 편집');
    const handles = button(page, '드래그로 순서 변경');
    await expect(handles.first()).toBeEnabled();
    const first = await handles.nth(0).boundingBox();
    const second = await handles.nth(1).boundingBox();
    if (!first || !second) throw new Error('순서 변경 버튼이 보이지 않음');
    const session = await page.context().newCDPSession(page);
    const x = first.x + first.width / 2;
    const y = first.y + first.height / 2;
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 12; i++) {
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove', touchPoints: [{ x, y: y + (second.y - first.y) * i / 12 }],
      });
    }
    await expect(page.getByText(/2번째 자리 위에 있어요/)).toBeAttached();
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await session.detach();
    await expect(button(page, '되돌리기')).toBeVisible();
    await page.reload();
    await expect(page.locator('[data-step-id]').first()).toContainText('초당한솔순두부');
  });
});

test('마우스로 장소를 옮긴 뒤 지도 번호 갱신, 다크 모드 확인창 색상', async ({ page }) => {
  await button(page, '일정 편집').click();
  const handles = page.getByRole('button', { name: '드래그로 순서 변경' });
  const first = await handles.nth(0).boundingBox();
  const second = await handles.nth(1).boundingBox();
  if (!first || !second) throw new Error('순서 변경 버튼이 보이지 않음');
  const x = first.x + first.width / 2;
  await page.mouse.move(x, first.y + first.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, second.y + second.height / 2, { steps: 18 });
  await expect(page.getByText(/2번째 자리 위에 있어요/)).toBeAttached();
  await page.mouse.up();
  await expect(page.locator('[data-step-id]').first()).toContainText('초당한솔순두부');
  await expect(page.locator('.shg-step-marker[title="1번 초당한솔순두부"]')).toBeVisible();
  // dnd-kit은 드롭 직후 50ms 동안 클릭 전파를 막으므로 누르는 시간을 둔다.
  await button(page, '편집 완료').click({ delay: 60 });
  await expect(button(page, '일정 편집')).toBeVisible();
  await button(page, '내 여행').click();
  await button(page, '다크 모드로 전환').click();
  await button(page, '내 여행 닫기').click();
  await button(page, '대안 2개').click();
  await page.getByRole('button', { name: /400년집 초당순두부/ }).click();
  await expect(button(page, '바꾸기')).toHaveCSS('background-color', 'rgb(166, 199, 239)');
  await button(page, '취소').click();
  await button(page, '일정 확정').click();
  await expect(button(page, '확정')).toHaveCSS('background-color', 'rgb(166, 199, 239)');
  await button(page, '취소').click();
  await button(page, '내 여행').click();
  await button(page, '라이트 모드로 전환').click();
  await button(page, '내 여행 닫기').click();
});


for (const width of [320, 1024, 1504]) {
  test(`지도에 표시된 장소를 넘기고 대안으로 이동 ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 760 });
    if (width < 1024) await button(page, '지도').click();
    const detail = page.getByRole('region', { name: '지도에서 선택한 장소' });
    await page.locator('.shg-step-marker[title^="1번 "]').click();
    await expect(button(page, '이전 장소')).toBeDisabled();
    await detail.getByRole('button', { name: '강문해변 사진 보기' }).click();
    await button(page, '사진 닫기').click();
    for (const name of ['초당한솔순두부', '콩밀베이커리', '경포해수욕장', '강릉 S9 스파펜션']) {
      await button(page, '다음 장소').click();
      await expect(detail).toContainText(name);
      await expect.poll(() => detail.evaluate(el => {
        const card = el.getBoundingClientRect();
        const pin = Array.from(document.querySelectorAll('.shg-step-marker')).find(icon => icon.clientWidth === 38);
        if (!pin) return false;
        const rect = pin.getBoundingClientRect();
        const map = document.querySelector('.leaflet-container')!.getBoundingClientRect();
        return rect.top >= map.top && rect.bottom <= card.top && rect.left >= map.left && rect.right <= map.right;
      })).toBe(true);
    }
    await expect(button(page, '다음 장소')).toBeDisabled();
    for (let i = 0; i < 3; i++) await button(page, '이전 장소').click();
    await button(page, '대안 보기').click();
    await expect(detail).toHaveCount(0);
    await expect(button(page, '대안 접기')).toBeVisible();
    const alternative = page.getByRole('button', { name: /400년집 초당순두부/ });
    await expect(alternative).toBeFocused();
    await alternative.click();
    await button(page, '취소').click();
    await button(page, '대안 접기').click();
  });
}

test('일정 폭을 마우스와 키보드로 바꾸고 초기화한 뒤 비회원 로그인으로 이동', async ({ page }) => {
  await expect(page.getByRole('banner')).toHaveCount(0);
  await expect(button(page, '내 여행')).toBeVisible();
  const resize = page.getByRole('separator', { name: '일정과 지도 너비 조절' });
  await expect(resize).toHaveAttribute('aria-valuenow', '35');
  await expect(page.locator('[data-trip-workspace] [aria-label="여행 일정"]')).toHaveCSS('width', '560px');
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(resize).toHaveAttribute('aria-valuenow', '36');
  await page.setViewportSize({ width: 1600, height: 900 });
  await expect(resize).toHaveAttribute('aria-valuenow', '35');
  const before = (await resize.boundingBox())!;
  await page.mouse.move(before.x + 9, before.y + 43);
  await page.mouse.down();
  await page.mouse.move(before.x + 89, before.y + 43, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await resize.boundingBox())!.x).toBeCloseTo(before.x + 80, 0);
  await resize.press('ArrowLeft');
  await expect.poll(async () => (await resize.boundingBox())!.x).toBeCloseTo(before.x + 48, 0);
  await resize.dblclick();
  await expect.poll(async () => (await resize.boundingBox())!.x).toBeCloseTo(before.x, 0);
  await resize.press('Home');
  await expect(page.locator('[data-trip-workspace] [aria-label="여행 일정"]')).toHaveCSS('width', '384px');
  await resize.press('Enter');
  await expect.poll(async () => (await resize.boundingBox())!.x).toBeCloseTo(before.x, 0);
  await button(page, '내 여행').click();
  const login = page.getByRole('link', { name: '로그인', exact: true });
  await expect(login.locator('svg').first()).toBeVisible();
  await login.click();
  await expect(page).toHaveURL(/login\?returnTo=%2Fapp%2Ftrips%2F9001/);
});

test('여행 정보, 장소 카드, 편집과 공유를 열고 닫아도 지도의 위치와 배율을 유지한다', async ({ page }) => {
  const positions = () => page.locator('.shg-step-marker').evaluateAll(pins =>
    pins.map(pin => {
      const rect = pin.getBoundingClientRect();
      return [Math.round(rect.left + rect.width / 2), Math.round(rect.top + rect.height / 2)];
    }),
  );
  await page.getByRole('tab').nth(1).click();
  await expect(page.locator('.shg-step-marker')).toHaveCount(3);
  await page.getByRole('button', { name: /^\d+일차 경로$/ }).click();
  const initial = await positions();
  for (const action of ['여행 정보 펼치기', '여행 정보 접기', '여행 정보 펼치기', '여행 상세 정보', '여행 상세 정보 닫기',
    '일정 더보기', '일정 더보기', '일정 편집', '편집 완료', '공유']) {
    await button(page, action).click();
    if (action === '공유') await expect(page.getByText(/공유 링크가 복사/)).toBeVisible();
    expect(await positions(), action).toEqual(initial);
  }
  await page.locator('.shg-step-marker[title^="2번 "]').click();
  await expect(button(page, '장소 정보 닫기')).toBeVisible();
  expect(await positions()).toEqual(initial);
  await button(page, '다음 장소').click();
  await expect(button(page, '다음 장소')).toBeDisabled();
  expect(await positions()).toEqual(initial);
  await button(page, '장소 정보 닫기').click();
  expect(await positions()).toEqual(initial);

  await page.locator('.leaflet-control-zoom-in').click();
  await expect.poll(positions).not.toEqual(initial);
  await expect(page.locator('.leaflet-zoom-anim')).toHaveCount(0);
  const zoomed = await positions();
  await button(page, '내 여행').click();
  await button(page, '내 여행 닫기').click();
  expect(await positions()).toEqual(zoomed);
  await expect(page.getByRole('tab').nth(1)).toHaveAttribute('aria-selected', 'true');
  await button(page, '여행 정보 접기').click();
  expect(await positions()).toEqual(zoomed);
  await page.getByRole('button', { name: /^\d+일차 경로$/ }).click();
  await expect.poll(positions).toEqual(initial);
});

test('2일차에서 제목을 저장하고 일정을 확정해도 날짜와 선택한 장소가 유지된다', async ({ page }) => {
  const day = page.getByRole('tab').nth(1);
  await day.click();
  const station = button(page, '강릉역');
  await station.click();
  await more(page, '제목·태그 편집 및 예산 변경');
  await page.getByPlaceholder('여행 제목').fill('강릉에서 보낸 주말');
  await button(page, '저장').click();
  await expect(page.locator('h1')).toHaveText('강릉에서 보낸 주말');
  await expect(day).toHaveAttribute('aria-selected', 'true');
  await expect(station).toHaveAttribute('aria-pressed', 'true');
  await button(page, '일정 확정').click();
  await button(page, '확정').click();
  await expect(page.getByText('확정됨', { exact: true })).toBeVisible();
  await expect(day).toHaveAttribute('aria-selected', 'true');
  await expect(station).toHaveAttribute('aria-pressed', 'true');
});

test('일정표 맨 위에는 구분선이 없고 스크롤할 때만 날짜 탭에 그림자가 생긴다', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 480 });
  const bar = page.locator('[data-day-navigation]');
  const timeline = page.getByRole('region', { name: '여행 일정' });
  await expect(bar).toHaveCSS('box-shadow', 'none');
  const bottom = await bar.evaluate(el => el.getBoundingClientRect().bottom);
  const marker = page.getByRole('tabpanel').getByText('1', { exact: true }).first();
  expect(await marker.evaluate(el => el.getBoundingClientRect().top) - bottom).toBeCloseTo(20, 0);
  await timeline.evaluate(el => el.scrollTop = 120);
  await expect(bar).not.toHaveCSS('box-shadow', 'none');
  await timeline.evaluate(el => el.scrollTop = 0);
  await expect(bar).toHaveCSS('box-shadow', 'none');
});

test('열흘 일정의 사진 크기와 폭 조절 후 선택한 날짜 유지', async ({ page }) => {
  await page.route('**/api/proxy/itineraries/9001', async route => {
    const response = await route.fetch();
    const json = await response.json();
    const sample = json.data.steps[0];
    json.data.endDate = '2026-12-28';
    json.data.steps = Array.from({ length: 10 }, (_, day) =>
      Array.from({ length: day === 0 ? 4 : 3 }, (_, i) => {
        const id = day * 4 + i + 1;
        const step = json.data.steps[i];
        return {
          ...step, id, stepOrder: id, dayNumber: day + 1,
          place: {
            ...step.place, id: 8000 + id,
            imageUrl: day === 1 ? null : i === 0 ? 'https://tong.visitkorea.or.kr/broken.jpg' : sample.place.imageUrl,
            imageLicense: i === 1 ? '공공누리 제3유형' : '공공누리 제1유형',
          },
        };
      }),
    ).flat();
    await route.fulfill({ response, json });
  });
  await page.route('https://tong.visitkorea.or.kr/**', route =>
    route.request().url().endsWith('/broken.jpg')
      ? route.fulfill({ status: 404 })
      : route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="64"/>' }));
  await page.reload();
  const tabs = page.getByRole('tab');
  const photos = page.getByRole('tabpanel').locator('[data-step-id] [data-photo]');
  await expect(tabs).toHaveCount(10);
  await expect(photos).toHaveCount(4);
  await expect(photos.first()).toHaveAttribute('data-photo', 'art');
  const expectUniformPhotos = async () => {
    const frames = await photos.evaluateAll(els => els.map(el => {
      const { x, width, height } = el.getBoundingClientRect();
      return { x, width, height };
    }));
    const first = frames[0];
    expect(first.width).toBeGreaterThanOrEqual(56);
    expect(first.width).toBeLessThanOrEqual(72);
    expect(first.height).toBe(first.width);
    for (const frame of frames.slice(1)) expect(frame).toEqual(first);
  };
  await expectUniformPhotos();
  await tabs.nth(1).click();
  await expect(photos).toHaveCount(3);
  await expectUniformPhotos();
  const home = page.getByRole('link', { name: 'SHG trip 홈으로 이동' });
  const start = await home.boundingBox();
  await tabs.nth(1).press('End');
  expect(await home.boundingBox()).toEqual(start);
  const last = tabs.last();
  await expect(last).toHaveAttribute('aria-selected', 'true');
  await expect(photos.first()).toHaveAttribute('data-photo', 'art');
  await expect(photos.nth(1).locator('img')).toHaveCSS('object-fit', 'contain');
  await expectUniformPhotos();
  for (const width of [1024, 768, 320]) {
    await page.setViewportSize({ width, height: 660 });
    await expect(last).toBeInViewport({ ratio: 0.99 });
    await expectUniformPhotos();
  }
});

test('생성 직후에만 여행 정보를 펼치고 새로고침하면 도시와 기간만 표시한다', async ({ page }) => {
  await page.goto('/preview/created/dark?city=부산');
  await expect(button(page, '여행 정보 접기')).toBeVisible();
  await expect(page.locator('[data-trip-info] h1')).toContainText('부산');
  await page.reload();
  await expect(button(page, '여행 정보 펼치기')).toContainText(/부산\s*· 1박 2일/);
  await expect(button(page, '여행 상세 정보')).toBeHidden();
});

for (const [width, height] of [[1024, 480], [1024, 600], [1100, 580]]) {
  test('짧은 화면에서도 여행 정보를 펼칠 때 핀이 튀지 않는다 ' + width + '×' + height, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const pins = page.locator('.shg-step-marker');
    const positions = () => pins.evaluateAll(list => list.map(pin => {
      const { x, y } = pin.getBoundingClientRect();
      return [x, y];
    }));
    await page.getByRole('button', { name: /^\d+일차 경로$/ }).click();
    const before = await positions();
    await button(page, '여행 정보 펼치기').click();
    await expect(button(page, '여행 상세 정보')).toBeInViewport();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(await positions()).toEqual(before);
  });
}

test('이동 복구는 서버의 두 날과 원래 순서까지 되돌리고, 삭제한 장소는 다시 넣는다', async ({ page }) => {
  const cards = page.locator('[data-step-id]');
  const names = () => cards.locator('h3').allTextContents();
  await button(page, '일정 편집').click();
  const original = await names();
  await expect(page.getByRole('tabpanel')).toContainText('택시 약 8분');
  await page.getByLabel('다른 날로 옮기기').first().selectOption('2');
  await expect(page.getByRole('status').filter({ hasText: '강문해변' })).toContainText('2일차 4번째');
  await button(page, '되돌리기').click();
  await expect.poll(names).toEqual(original);
  await button(page, '장소 삭제').nth(1).click();
  await button(page, '삭제').click();
  await expect(cards).toHaveCount(4);
  await page.getByText(/최근 변경 내역/).click();
  await expect(page.locator('details').getByText(/초당한솔순두부 삭제/)).toBeVisible();
  await button(page, '되돌리기').click();
  await expect.poll(names).toEqual(original);
  await page.reload();
  await expect.poll(names).toEqual(original);
  await page.getByRole('tab').nth(1).click();
  await expect(cards).toHaveCount(3);
});

test('느린 편집 중 중복 저장과 이탈을 막고 실패하면 이전 순서를 유지한다', async ({ page }) => {
  const cards = page.locator('[data-step-id]');
  let calls = 0;
  let finish!: () => void;
  const pending = new Promise<void>(resolve => { finish = resolve; });
  await page.route(url => /\/steps\/\d+\/move$/.test(url.pathname), async route => {
    calls++;
    await pending;
    await route.fulfill({ status: 422, json: { success: false, error: { message: '옮길 수 없는 시간이에요.' } } });
  });
  await button(page, '일정 편집').click();
  await page.getByLabel('다른 날로 옮기기').first().selectOption('2');
  await expect(button(page, '편집 완료')).toBeDisabled();
  await expect(page.getByLabel('다른 날로 옮기기').first()).toBeDisabled();
  await expect(button(page, '장소 삭제').first()).toBeDisabled();
  await expect(page.getByText('일정 저장 중…')).toBeVisible();
  const desktopHome = page.locator('a[aria-label="SHG trip 홈으로 이동"]:visible');
  await expect.poll(() => desktopHome.evaluate(el => !!el.closest('[inert]'))).toBe(true);
  await page.setViewportSize({ width: 375, height: 812 });
  const home = page.locator('a[aria-label="내 여행 홈으로 이동"]:visible');
  await expect(home).toHaveCount(1);
  await expect.poll(() => home.evaluate(el => !!el.closest('[inert]'))).toBe(true);
  await expect(page.locator('[inert] > [data-trip-switcher]')).toHaveCount(1);
  finish();
  await expect(page.locator('[inert] > [data-trip-switcher]')).toHaveCount(0);
  await expect.poll(() => home.evaluate(el => !!el.closest('[inert]'))).toBe(false);
  await page.setViewportSize({ width: 1600, height: 900 });
  await expect(page.getByText('옮길 수 없는 시간이에요.')).toBeVisible();
  await expect(cards).toHaveCount(5);
  await expect(cards.first()).toContainText('강문해변');
  await expect(button(page, '편집 완료')).toBeEnabled();
  expect(calls).toBe(1);
});

test('하루 요약에서 부가 안내만 접고 시간 충돌은 바로 표시한다', async ({ page }) => {
  await page.route('**/api/proxy/itineraries/9001', async route => {
    const response = await route.fetch();
    const json = await response.json();
    json.data.qualityNotices = [
      '1일차 점심과 저녁이 같은 종류예요.', '1일차 점심과 저녁이 같은 종류예요.',
      '1일차 예약을 확인해 주세요.', '여행 전체 · ‘야경 보기’을(를) 일정에 넣지 못했어요.',
      '2일차 출발 시각에 맞추기 어려워요.',
    ];
    await route.fulfill({ response, json });
  });
  await page.reload();
  const notes = page.getByRole('complementary', { name: '일정 참고 사항' });
  const disclosure = button(page, '참고 2개');
  await expect(disclosure).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText('예약을 확인해 주세요')).toBeVisible();
  await expect(page.getByText(/점심과 저녁이 같은 종류/)).toBeHidden();
  await disclosure.press('Enter');
  await expect(notes.getByText('점심과 저녁이 같은 종류예요')).toHaveCount(1);
  await expect(notes).toContainText('‘야경 보기’를 일정에 넣지 못했어요');
  await page.getByRole('tab').first().press('ArrowRight');
  await expect(page.getByText('출발 시각에 맞추기 어려워요')).toBeVisible();
  await expect(button(page, '참고 1개')).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText(/점심과 저녁이 같은 종류/)).toHaveCount(0);
});

test('작은 화면에서 이동 정보는 해당 구간에만 남고 접은 안내는 지도를 가리지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/preview/result/light?city=강릉&notes=1');
  const toggle = button(page, '참고 2개');
  await expect(toggle).toBeVisible();
  const center = async (name: string) => page.getByText(name, { exact: true }).evaluate(node => {
    const box = node.getBoundingClientRect();
    return box.y + box.height / 2;
  });
  expect(Math.abs(await center('참고 2개') - await center('이동 약 38분'))).toBeLessThan(3);
  await expect(page.getByRole('tabpanel').getByText('택시 약 8분 · 2.1km')).toBeVisible();
  await expect(page.getByText(/택시로 이동해요/)).toHaveCount(0);
  await toggle.click();
  await expect(page.getByText(/경포호 자전거/)).toBeVisible();
  await button(page, '지도').click();
  await expect(toggle).toBeHidden();
  await expect(page.getByText(/경포호 자전거/)).toBeHidden();
  await button(page, '일정').click();
  await expect(toggle).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('다른 화면에서 먼저 변경했다면 복구로 최신 순서를 덮지 않는다', async ({ page }) => {
  await button(page, '일정 편집').click();
  await page.getByLabel('다른 날로 옮기기').first().selectOption('2');
  await expect(button(page, '되돌리기')).toBeVisible();
  let writes = 0;
  await page.route('**/api/proxy/itineraries/9001', async route => {
    const response = await route.fetch();
    const json = await response.json();
    json.data.steps.at(-1).place.name = '변경된 장소';
    json.data.steps.at(-1).place.nameKo = null;
    json.data.steps.at(-1).place.id += 100;
    await route.fulfill({ response, json });
  });
  await page.route(url => /\/(?:undo|steps\/\d+\/move)$/.test(url.pathname), route => { writes++; return route.abort(); });
  await button(page, '되돌리기').click();
  await expect(page.getByText('다른 곳에서 일정이 바뀌었어요. 최신 내용으로 다시 불러왔어요.')).toBeVisible();
  await expect(page.getByRole('tabpanel')).toContainText('변경된 장소');
  await expect(button(page, '되돌리기')).toHaveCount(0);
  expect(writes).toBe(0);
});

test('복구 요청이 충돌하면 재삽입하지 않고 서버에 저장된 일정을 유지한다', async ({ page }) => {
  await button(page, '일정 편집').click();
  await button(page, '장소 삭제').first().click();
  await button(page, '삭제').click();
  let writes = 0;
  await page.route(url => url.pathname.endsWith('/undo'), route => {
    writes++;
    expect(route.request().method()).toBe('POST');
    expect(new URL(route.request().url()).searchParams.get('expectedVersion')).toBe('1');
    return route.fulfill({ status: 409, json: { success: false } });
  });
  await button(page, '되돌리기').click();
  await expect(page.getByText('다른 곳에서 일정이 바뀌었어요. 최신 내용으로 다시 불러왔어요.')).toBeVisible();
  await expect(button(page, '되돌리기')).toHaveCount(0);
  expect(writes).toBe(1);
  await page.reload();
  await expect(page.locator('[data-step-id]')).toHaveCount(4);
  await expect(page.getByRole('tabpanel')).not.toContainText('강문해변');
});
