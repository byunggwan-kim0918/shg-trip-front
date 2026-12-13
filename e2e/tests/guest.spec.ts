import { test, expect } from '@playwright/test';

/** 로그인 없이 쓰는 비회원 흐름. 생성·대화 답(LLM)은 부르지 않는다. */
test.describe('guest (no login)', () => {
  test('세션 없이 새 여행 화면에 들어오면 비회원 세션을 받고 대화를 시작한다', async ({ page, context }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e.message)));

    await page.goto('/app/trips/new');

    await expect(page).toHaveURL(/\/app\/trips\/new/);
    await page.getByRole('button', { name: '내 여행', exact: true }).click();
    await expect(page.getByRole('dialog', { name: '내 여행' }).getByRole('link', { name: '로그인' })).toBeVisible();
    await expect(page.getByRole('button', { name: '사용자 메뉴' })).toHaveCount(0);
    const cookies = await context.cookies();
    expect(cookies.map((c) => c.name)).toEqual(expect.arrayContaining(['__session', '__guest', 'refresh_token']));
    expect(cookies.find((c) => c.name === '__session')?.httpOnly).toBe(true);
    expect(errors, `page errors: ${errors.join(' | ')}`).toEqual([]);
  });

  test('비회원 남은 생성 횟수를 서버 값으로 보여 준다', async ({ page }) => {
    await page.goto('/app/trips/new');
    await page.getByRole('button', { name: '내 여행', exact: true }).click();
    await expect(page.getByRole('dialog', { name: '내 여행' }).getByRole('link', { name: '로그인' })).toBeVisible();
    const quota = await page.evaluate(async () => {
      const res = await fetch('/api/proxy/itineraries/generation-quota', { credentials: 'include' });
      return (await res.json()).data;
    });
    expect(quota.guest).toBe(true);
    expect(quota.limit).toBe(5);
    expect(quota.remaining).toBeLessThanOrEqual(5);
  });

  test('비회원 세션으로도 로그인 화면에 갈 수 있고, 회원 전용 API는 막힌다', async ({ page }) => {
    await page.goto('/app/trips');
    await expect(page.getByRole('link', { name: '로그인' }).first()).toBeVisible();
    await page.goto('/login');
    await expect(page).toHaveURL(/\/login/);
    const status = await page.evaluate(async () => {
      const res = await fetch('/api/proxy/users/profile', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname: '비회원' }),
      });
      return res.status;
    });
    expect(status).toBe(403);
  });
});
