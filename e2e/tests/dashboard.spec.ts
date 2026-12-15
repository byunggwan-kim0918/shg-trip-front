import { test, expect } from '../fixtures/auth';

/** 인증된 대시보드 + 계정 메뉴. 변형 없는 안전 검증 (실데이터 무변경). */
test.describe('dashboard (authenticated)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/app/trips');
  });

  test('dashboard loads with content and avatar', async ({ page }) => {
    await expect(page.locator('body')).not.toBeEmpty();
    await expect(page.getByLabel('사용자 메뉴').first()).toBeVisible();
  });

  test('theme toggle flips light/dark', async ({ page }) => {
    await page.getByLabel('사용자 메뉴').click();
    const toggle = page.getByRole('switch', { name: '다크 모드' });
    const before = await toggle.getAttribute('aria-checked');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', before === 'true' ? 'false' : 'true');
  });

  test('list search narrows the cards', async ({ page }) => {
    const search = page.getByRole('main').getByRole('searchbox', { name: '여행지 또는 일정 이름' });
    await search.fill('없는 여행지');
    await expect(page.getByText(/일치하는 여행이 없어요|불러온 여행에는 없어요/)).toBeVisible();
    await expect(page.getByRole('button', { name: '일정 메뉴' })).toHaveCount(0);
  });

  test('avatar menu opens with 로그아웃', async ({ page }) => {
    await page.getByLabel('사용자 메뉴').first().click();
    await expect(page.locator('button:not([aria-label])', { hasText: '로그아웃' })).toBeVisible();
  });

  test('목록을 불러오는 동안 빈 상태 대신 골격을 보여준다', async ({ page }) => {
    await page.route('**/api/proxy/itineraries?**', async (route) => {
      await new Promise((r) => setTimeout(r, 800));
      await route.continue();
    });
    await page.goto('/app/trips');
    await expect(page.locator('#app-sidebar')).toHaveCount(0);
    await expect(page.getByLabel('내 여행을 불러오는 중')).toBeVisible();
    await expect(page.getByText('여행이 쌓여요')).toHaveCount(0);
  });

  test('목록을 못 불러오면 빈 상태가 아니라 다시 시도를 보여준다', async ({ page }) => {
    let fail = true;
    await page.route('**/api/proxy/itineraries?**', (route) => (fail
      ? route.fulfill({ status: 500, contentType: 'application/json',
        body: JSON.stringify({ success: false, data: null, error: { code: 'COMMON_001', message: 'x' } }) })
      : route.continue()));
    await page.goto('/app/trips');

    await expect(page.getByText('내 여행을 불러오지 못했어요')).toBeVisible();
    await expect(page.getByRole('button', { name: '다시 시도' })).toHaveCount(1);
    await expect(page.getByText('여행이 쌓여요')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: '어디로 떠나볼까요?' })).toHaveCount(0);
    await page.screenshot({ path: test.info().outputPath('list-error.png') });

    fail = false;
    await page.getByRole('button', { name: '다시 시도' }).last().click();
    await expect(page.getByRole('main').getByRole('heading', { name: '내 여행', exact: true })).toBeVisible();
  });

  test('my-trips list renders trip cards with menus', async ({ page }) => {
    await page.goto('/app/trips');
    await expect(page.locator('button[aria-label="일정 메뉴"]').first()).toBeVisible({ timeout: 6000 });
  });
});

test('닉네임 저장 실패 후 다시 저장하면 로그인 전 여행으로 돌아간다', async ({ page }) => {
  let attempts = 0;
  await page.addInitScript(() => {
    if (location.pathname === '/onboarding') sessionStorage.setItem('shg_login_return_to', '/app/trips/9101');
  });
  await page.route('**/api/auth/session', route => route.fulfill({
    // 저장 성공 후 상세에 진입하면 AuthGuard가 회원 정보를 다시 조회한다.
    json: { data: { isAuthenticated: true, user: { id: 1, guest: false, nickname: attempts >= 2 ? '여행자' : null } } },
  }));
  await page.route('**/api/proxy/**', route => {
    if (new URL(route.request().url()).pathname !== '/api/proxy/users/profile') return route.fulfill({ json: { data: null } });
    expect(route.request().method()).toBe('PATCH');
    expect(route.request().postDataJSON()).toEqual({ nickname: '여행자' });
    return ++attempts === 1
      ? route.fulfill({ status: 400, json: { error: { message: '저장 실패' } } })
      : route.fulfill({ json: { data: {} } });
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/onboarding');
  const name = page.getByRole('textbox', { name: /닉네임/ });
  const submit = page.getByRole('button', { name: '시작하기' });
  await name.fill('김');
  await expect(submit).toBeDisabled();
  await name.fill(' 여행자 ');
  await submit.click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText('저장 실패');
  await submit.click();
  await expect(page).toHaveURL(/\/app\/trips\/9101$/);
  await expect(page.getByLabel('사용자 메뉴').first()).toBeVisible();
  expect(attempts).toBe(2);
});
