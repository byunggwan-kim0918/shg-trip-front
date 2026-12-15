import { test, expect } from '@playwright/test';
import { join } from 'node:path';

for (const width of [390, 1280]) {
  test(`장소 사진 검색·대안·상세 ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const ids = [3487598, 3487599, 3487601, 3487594, 3487595, 3487597];
    const url = (id: number) => `https://tong.visitkorea.or.kr/cms/resource/${id % 100 < 10 ? '0' : ''}${id % 100}/${id}_image2_1.jpg`;
    const place = { id: 1661739, name: '경복궁', latitude: 37.5796, longitude: 126.977, country: 'KR',
      region: 'Seoul', category: 'Landmarks and Outdoors > Palace', address: '서울 종로구', imageUrl: url(ids[0]),
      imageCredit: '한국관광공사', imageLicense: '공공누리 제1유형' };
    const blank = { ...place, id: 2, name: '미확인 장소', imageUrl: null };
    const trip = { id: 9020, title: '서울 고궁 산책', destination: '서울', startDate: '2026-12-06', endDate: '2026-12-06',
      status: 'DRAFT', coverImage: url(999), tags: [], qualityNotices: [], steps: [place, blank].map((p, i) => ({
        id: i + 1, dayNumber: 1, stepOrder: i + 1, startTime: i ? '13:00' : '10:00', endTime: i ? '14:00' : '11:00',
        place: p, alternatives: i ? [{ id: 12, optionOrder: 1, place }] : [],
      })) };
    let calls = 0;
    let recover = false;
    const broken = { ...blank, id: 3, name: '빵집', category: 'Bakery', imageUrl: url(999) };
    trip.steps.push({ ...trip.steps[0], id: 3, stepOrder: 3, place: broken });

    await page.route('**/*', async (route) => {
      const u = new URL(route.request().url());
      if (u.hostname === 'tong.visitkorea.or.kr') {
        const id = Number(u.pathname.match(/(\d+)_image/)?.[1]);
        if (!ids.includes(id)) return route.fulfill({ status: 404 });
        const dir = process.env.PHOTO_TEST_DIR;
        return dir ? route.fulfill({ path: join(dir, id + '.jpg'), contentType: 'image/jpeg' })
          : route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="48"><rect width="64" height="48" fill="teal"/></svg>' });
      }
      if (!['localhost', '127.0.0.1'].includes(u.hostname)) return route.abort();
      if (!u.pathname.startsWith('/api/')) return route.continue();
      let data: unknown = { content: [], totalPages: 0, totalElements: 0 };
      if (u.pathname.endsWith('/auth/session')) data = { isAuthenticated: true, user: { id: 1, nickname: '사진 검증' } };
      if (u.pathname.endsWith('/itineraries/9020')) data = trip;
      if (u.pathname.endsWith('/places/search')) data = { content: [place] };
      if (u.pathname.endsWith('/places/2')) data = blank;
      if (u.pathname.endsWith('/places/3')) {
        if (!recover) return route.fulfill({ status: 503 });
        data = { ...broken, images: [{ url: url(ids[1]) }] };
      }
      if (u.pathname.endsWith('/places/1661739')) {
        calls++;
        data = { ...place, images: [999, ...ids, ids[0]].map((id) => ({ url: url(id), credit: place.imageCredit, license: place.imageLicense })) };
      }
      return route.fulfill({ json: { success: true, data } });
    });
    await page.goto('/app/trips/9020');
    const card = page.locator('[data-step-id="1"]');
    const decoded = async (selector: ReturnType<typeof page.locator>) => {
      await selector.scrollIntoViewIfNeeded();
      await expect.poll(() => selector.evaluate((n) => (n as HTMLImageElement).naturalWidth)).toBe(process.env.PHOTO_TEST_DIR ? 940 : 64);
    };
    await decoded(card.locator('img'));
    expect(calls).toBe(0);
    const empty = page.getByRole('button', { name: '미확인 장소 사진 확인' });
    await expect(empty.locator('svg')).toBeVisible();
    await empty.click();
    await expect(page.getByRole('dialog')).toContainText('아직 등록된 사진이 없어요.');
    await page.getByLabel('사진 닫기').click();
    const failed = page.locator('[data-step-id="3"] button[aria-label*="사진"]');
    await failed.scrollIntoViewIfNeeded();
    await expect(failed.locator('svg')).toBeVisible();
    const frame = (el: Element) => {
      const { x, width, height } = el.getBoundingClientRect();
      return { x, width, height };
    };
    const reference = await card.locator('[data-photo="cover"] button').evaluate(frame);
    expect(reference.width).toBe(reference.height);
    expect(await empty.evaluate(frame)).toEqual(reference);
    expect(await failed.evaluate(frame)).toEqual(reference);
    await failed.click();
    await expect(page.getByRole('dialog')).toContainText('사진을 불러오지 못했어요.');
    recover = true;
    await page.getByRole('button', { name: '다시 시도', exact: true }).click();
    await expect(page.getByRole('dialog').locator('img')).toHaveAttribute('src', url(ids[1]));
    await decoded(page.getByRole('dialog').locator('img'));
    await page.getByLabel('사진 닫기').click();
    await decoded(failed.locator('img'));
    expect(await failed.evaluate(frame)).toEqual(reference);
    await card.getByLabel('경복궁 사진 보기').click();
    const gallery = page.getByRole('dialog', { name: '경복궁 사진' });
    await expect(gallery).toContainText('한국관광공사');
    await gallery.getByLabel('다음 사진').click();
    await expect(gallery.locator('img')).toHaveAttribute('src', url(ids[1]));
    await decoded(gallery.locator('img'));
    await expect(gallery).toContainText('2 / 6');
    await gallery.getByLabel('이전 사진').click();
    await expect(gallery).toContainText('1 / 6');
    await gallery.getByLabel('다음 사진').click();
    await decoded(gallery.locator('img'));
    if (process.env.PHOTO_TEST_DIR) await gallery.screenshot({ path: join(process.env.PHOTO_TEST_DIR, 'gallery-' + width + '.png') });
    for (const id of ids.slice(2)) {
      await gallery.getByLabel('다음 사진').click();
      await expect(gallery.locator('img')).toHaveAttribute('src', url(id));
      await decoded(gallery.locator('img'));
    }
    await page.keyboard.press('Escape');
    await card.getByLabel('경복궁 사진 보기').click();
    await gallery.getByLabel('사진 닫기').click();
    expect(calls).toBe(1);
    await page.getByRole('button', { name: '대안 1개', exact: true }).click();
    const alt = page.locator('[data-step-id="2"]');
    await decoded(alt.locator('img').first());
    await alt.getByRole('button', { name: '사진 출처 보기' }).click();
    const credit = page.getByRole('dialog', { name: '사진 출처' });
    await expect(credit).toContainText('한국관광공사');
    await page.keyboard.press('Escape');
    await expect(credit).toHaveCount(0);
    await page.getByRole('button', { name: '대안 접기', exact: true }).click();
    await page.getByRole('button', { name: '일정 더보기' }).click();
    await page.getByRole('button', { name: '일정 편집', exact: true }).click();
    await page.getByLabel('넣을 장소 이름').fill('경복궁');
    await page.getByRole('button', { name: '찾기', exact: true }).click();
    const search = page.locator('section[aria-label*="장소 넣기"]');
    await decoded(search.locator('img'));
    await search.getByRole('button', { name: '사진 출처 보기' }).click();
    await expect(credit).toContainText('공공누리 제1유형');
    await page.keyboard.press('Escape');
    await search.getByRole('button', { name: '경복궁 사진 보기' }).click();
    await expect(gallery).toContainText('한국관광공사');
    await gallery.getByLabel('사진 닫기').click();
  });
}
