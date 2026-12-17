import { test, expect } from '@playwright/test';

/** 비인증 공개 surface — 세션 없이 접근 가능한 화면과 라우팅 가드. */
test.describe('public surface (anonymous)', () => {
  test('카카오 스크랩에 페이지별 공유 제목과 공개 이미지가 전달된다', async ({ request }) => {
    const headers = { 'User-Agent': 'facebookexternalhit/1.1; kakaotalk-scrap/1.0' };
    const cards = [
      ['/', 'SHG trip | 여행 일정 만들기', 'shg-trip-v2'],
      ['/trips', '국내·일본 여행 코스 추천', 'travel-v1'],
      ['/trips/kyoto', '교토 여행 코스 추천', 'kyoto-v1'],
      ['/trips/kyoto/1night-2days-food', '교토', 'kyoto-v1'],
      ['/trips/seoul', '서울 여행 코스 추천', 'travel-v1'],
    ];

    for (const [path, title, imageName] of cards) {
      const response = await request.get(path, { headers });
      expect(response.ok(), path).toBe(true);
      const head = (await response.text()).split('</head>')[0];
      const images = [...head.matchAll(/<meta property="og:image" content="([^"]+)"/g)];
      expect(images, path).toHaveLength(1);
      const url = new URL(images[0][1]);
      expect(url.pathname).toBe(`/share/${imageName}.jpg`);
      expect(head).toContain(`name="twitter:image" content="${url.href}"`);
      expect(head).toContain(`name="twitter:title" content="${title}`);
      expect(head).toContain(`property="og:title" content="${title}`);
      expect(head).toContain('property="og:image:width" content="1200"');
      expect(head).toContain('property="og:image:height" content="630"');

      const image = await request.get(url.pathname, { headers });
      expect(image.status()).toBe(200);
      expect(image.headers()['content-type']).toContain('image/jpeg');
    }

    const previous = await request.get('/opengraph-image', { headers, maxRedirects: 0 });
    expect(previous.status()).toBe(308);
    expect(previous.headers().location).toBe('/share/shg-trip-v2.jpg');
  });

  test('landing page renders without JS errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e.message)));
    await page.goto('/');
    await expect(page).toHaveTitle('SHG trip · 여행 플래너');
    const description = 'AI와 대화하며 완성하는 맞춤 여행 플래너. 여행지와 취향을 이야기하면 날짜별 일정과 동선, 이동 시간, 예상 비용을 정리해 드려요.';
    for (const selector of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[name="twitter:description"]']) {
      await expect(page.locator(selector)).toHaveAttribute('content', description);
    }
    await expect(page.locator('footer small')).toHaveText('© SHG trip');
    const site = await page.locator('script[type="application/ld+json"]').evaluateAll(nodes =>
      nodes.map(node => JSON.parse(node.textContent ?? '{}')).find(data => data['@type'] === 'WebSite')
    );
    expect(site.name).toBe('SHG trip');
    expect(site.alternateName).toContain('myshgtrip');
    await expect(page.locator('link[rel="canonical"]')).toHaveJSProperty('href', site.url);
    await expect(page.locator('body')).not.toBeEmpty();
    expect(errors, `page errors: ${errors.join(' | ')}`).toEqual([]);
  });

  test('모바일 랜딩은 작은 반동에는 장면을 유지하고 역스크롤과 모션 설정을 따른다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    const album = page.locator('section[aria-labelledby="home-title"]');
    const chat = page.locator('#chat');
    const move = (section: typeof album, stop: number, offset: number) =>
      section.evaluate(async (el, { stop, offset }) => {
        const start = window.scrollY + el.getBoundingClientRect().top;
        const range = el.clientHeight - el.firstElementChild!.clientHeight;
        window.scrollTo({ top: start + range * stop + offset, behavior: 'instant' });
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      }, { stop, offset });

    const trail = album.locator('svg').first();
    expect(await trail.evaluate(el => getComputedStyle(el).transitionProperty)).not.toContain('margin');
    for (const [section, stop] of [[album, .81], [chat, .55]] as const) {
      const scene = section.locator('[data-scene]');
      await move(section, stop, -24);
      await expect(scene).toHaveAttribute('data-scene', '2');
      await move(section, stop, 3);
      await expect(scene).toHaveAttribute('data-scene', '3');
      await move(section, stop, -3);
      await expect(scene).toHaveAttribute('data-scene', '3');
      await move(section, stop, -24);
      await expect(scene).toHaveAttribute('data-scene', '2');
    }

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(chat.locator('[data-scene]')).toHaveAttribute('data-scene', '4');
    await expect(album.locator('figure').first()).toBeHidden();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await move(album, 0, 0);
    await expect(album.locator('[data-scene]')).toHaveAttribute('data-scene', '0');
  });

  test('작은 화면에서 사진 크기와 읽던 대화가 유지된다', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    const album = page.locator('section[aria-labelledby="home-title"]');
    const cards = album.locator('figure');
    await expect(cards).toHaveCount(3);
    const heights = () => cards.evaluateAll(nodes => nodes.map(n => n.clientHeight));
    const [cardHeight] = await heights();
    expect(cardHeight).toBeGreaterThan(0);
    expect(await heights()).toEqual([cardHeight, cardHeight, cardHeight]);
    await album.evaluate(el => window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top
      + (el.clientHeight - el.firstElementChild!.clientHeight) * .65));
    await expect(cards.last()).toHaveAttribute('data-front', 'true');
    await expect(cards.last().locator('figcaption span')).toBeVisible();
    expect(await heights()).toEqual([cardHeight, cardHeight, cardHeight]);

    const chat = page.locator('#chat');
    const readChat = () => chat.evaluate(el => window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top
      + (el.clientHeight - el.firstElementChild!.clientHeight) * .6));
    await page.setViewportSize({ width: 320, height: 480 });
    await readChat();
    await expect(chat.getByRole('article')).toBeInViewport({ ratio: .99 });

    await page.setViewportSize({ width: 375, height: 541 });
    await readChat();
    for (const height of [541, 540, 539, 541]) {
      await page.setViewportSize({ width: 375, height });
      await expect(chat.locator('[data-scene]')).toHaveAttribute('data-scene', '3');
      await expect(chat.getByRole('heading', { name: '대화 예시' })).toBeInViewport();
      await expect(chat.getByRole('article')).toBeInViewport({ ratio: .99 });
    }
    for (const height of [390, 540, 541]) {
      await page.setViewportSize({ width: 844, height });
      await expect(cards.first()).toBeHidden();
      await expect(chat.locator('[data-scene]')).toHaveAttribute('data-scene', '4');
    }
  });

  test('스크롤 대화는 시장 순서만 바꾸고 여행 사례 화살표는 코스를 함께 바꾼다', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    const timeline = page.getByRole('article', { name: '대화에 따라 바뀌는 일정' });
    const rows = timeline.getByRole('listitem').locator(':scope > [aria-hidden="false"]');
    const progress = (fraction: number) => page.locator('#chat').evaluate((section, value) => {
      const distance = section.clientHeight - section.firstElementChild!.clientHeight;
      window.scrollTo({ top: window.scrollY + section.getBoundingClientRect().top + distance * value, behavior: 'instant' });
    }, fraction);

    const exampleTitle = page.getByRole('heading', { name: '대화 예시' });
    await page.evaluate(() => document.fonts.ready);
    await progress(.03);
    await expect(exampleTitle).toBeInViewport();
    const titleY = await exampleTitle.evaluate((element) => element.getBoundingClientRect().top);
    const guide = page.locator('#chat [data-speaker="guide"]').first();
    await expect(guide.locator('svg')).toHaveCount(1);
    const opacity = () => guide.evaluate(el => Number(getComputedStyle(el).opacity));
    await progress(.08);
    await expect(guide).toHaveAttribute('aria-hidden', 'true');
    await expect.poll(opacity).toBe(0);
    await progress(.145);
    await expect(guide).toHaveAttribute('aria-hidden', 'false');
    await expect.poll(opacity).toBe(1);
    const changes = await page.locator('#chat').evaluate(async section => {
      const y = scrollY + section.getBoundingClientRect().top;
      const range = section.clientHeight - section.firstElementChild!.clientHeight;
      let count = 0;
      const observer = new MutationObserver(entries => { count += entries.length; });
      observer.observe(section, { subtree: true, attributes: true, attributeFilter: ['style', 'data-scene'] });
      for (const value of [.16, .22, .31, .24, .15]) {
        window.scrollTo({ top: y + range * value, behavior: 'instant' });
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      }
      observer.disconnect();
      return count;
    });
    expect(changes).toBe(0);
    await progress(.04);
    await expect.poll(opacity).toBeLessThan(.12);
    await progress(.65);
    await expect(rows.first()).toContainText('12:00중앙시장');
    await progress(.9);
    await expect(rows.first()).toContainText('12:00안목해변');
    await expect(rows.last()).toContainText('18:00');
    expect(await exampleTitle.evaluate((element) => element.getBoundingClientRect().top)).toBeCloseTo(titleY, 0);
    await page.getByRole('button', { name: '경주 대화' }).click();
    await expect(timeline.getByRole('heading')).toHaveText('경주');
    await expect(rows.last()).toContainText('동궁과 월지');
    await page.getByRole('button', { name: '부산 대화' }).click();
    await expect(timeline.getByRole('heading')).toHaveText('부산');
    await expect(rows.nth(2)).toContainText('18:00청사포');
    await page.getByRole('button', { name: '강릉 대화' }).click();
    await progress(.65);
    await expect(rows.first()).toContainText('중앙시장');

    const stories = page.getByRole('region', { name: '다른 여행 사례' });
    const previous = stories.getByRole('button', { name: '이전 여행 사례' });
    await previous.focus();
    await previous.press('Enter');
    await expect(previous).toBeFocused();
    await expect(stories.getByRole('link', { name: '전체 일정 보기' })).toHaveAttribute('href', /gangneung/);
    await stories.getByRole('button', { name: '다음 여행 사례' }).click();
    await expect(stories.getByRole('link', { name: '전체 일정 보기' })).toHaveAttribute('href', /gyeongju/);
  });

  test('도시를 바꾸면 첫날부터 한글로 읽고 상세에서 현지 이름도 찾을 수 있다', async ({ page }) => {
    await page.goto('/#courses');
    const courses = page.getByRole('region', { name: '도시별 여행 코스' });
    await courses.getByRole('button', { name: '경주', exact: true }).click();
    await courses.getByRole('button', { name: '3일차' }).click();
    await courses.getByRole('button', { name: '교토', exact: true }).click();
    for (const day of [1, 2]) {
      if (day === 2) await courses.getByRole('button', { name: '2일차' }).click();
      const itinerary = courses.getByRole('list', { name: `교토 ${day}일차 일정` });
      await expect(itinerary).toBeVisible();
      await expect(itinerary).not.toContainText(/[ぁ-んァ-ヶ一-龠a-zA-Z]/u);
    }
    await courses.getByRole('link', { name: '교토 전체 일정 보기' }).click();
    const market = page.getByRole('article').filter({ has: page.getByRole('heading', { name: '니시키시장' }) });
    await expect(market).toContainText('錦市場');
  });

  test('모션 줄이기에서는 첫 화면에서 비회원 여행을 시작할 수 있다', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/');
    const start = page.getByRole('main').getByRole('link', { name: /새 여행 시작/ });
    await expect(start).toBeInViewport();
    await expect(start).toHaveAttribute('href', '/app/trips/new');
    await expect(start).toContainText('다음엔 어디로 갈까요?');
    await expect(start.locator('img')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

    const messages = page.locator('#chat [data-speaker][aria-hidden="false"]');
    await expect(messages).toHaveCount(5);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(messages).toHaveCount(1);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(messages).toHaveCount(5);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(messages).toHaveCount(1);
  });

  test('여행 코스와 자주 묻는 질문 사이에서 새 여행을 시작할 수 있다', async ({ page }) => {
    await page.goto('/#plan-trip');
    const invitation = page.getByRole('main').getByRole('link', { name: /우리도 슬슬 떠날까요/ });
    await expect(invitation.locator(':scope > svg')).toBeVisible();
    await expect(page.locator('#courses + #plan-trip + #faq')).toHaveCount(1);
    await expect(invitation).toHaveAttribute('href', '/app/trips/new');
    await expect(page.getByRole('contentinfo').getByRole('link', { name: /우리도 슬슬 떠날까요/ })).toHaveCount(0);
    await page.setViewportSize({ width: 320, height: 568 });
    await page.evaluate(() => document.fonts.ready);
    expect(await invitation.evaluate(el => el.clientWidth <= el.parentElement!.clientWidth)).toBe(true);
  });

  test('탈퇴 완료 안내는 헤더 아래에서 닫을 수 있다', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.addInitScript(() => sessionStorage.setItem('shg_withdrawn_notice', '1'));
    await page.goto('/?withdrawn=1');
    const notice = page.getByRole('status').filter({ hasText: '회원 탈퇴가 완료됐어요.' });
    await expect(notice).toBeVisible();
    const navigation = page.getByRole('navigation', { name: '메인 메뉴' });
    await expect.poll(async () => {
      const header = await navigation.boundingBox();
      const banner = await notice.boundingBox();
      return !!header && !!banner && header.y + header.height <= banner.y;
    }).toBe(true);
    await notice.getByRole('button', { name: '닫기' }).click();
    await expect(notice).toHaveCount(0);
    await expect(page).not.toHaveURL(/withdrawn/);
  });

  test('첫 화면에서 로그인과 내 여행을 구분하고 로그인에서 약관과 홈을 연다', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    let guest = true;
    await page.route('**/api/auth/session', route => route.fulfill({
      json: { data: { isAuthenticated: true, user: { guest } } },
    }));
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: '메인 메뉴' });
    await expect(nav.getByRole('link', { name: '여행 시작' })).toHaveAttribute('href', '/app/trips/new');
    await nav.getByRole('link', { name: '로그인' }).click();
    await expect(page.getByRole('heading', { name: 'SHG trip 로그인' })).toBeVisible();
    for (const name of ['카카오로 계속하기', 'Google로 계속하기', '네이버로 계속하기']) {
      await expect(page.getByRole('button', { name })).toBeInViewport();
    }
    await page.getByRole('button', { name: /모드로 전환/ }).click();
    await expect(page.getByRole('main').getByRole('link', { name: '이용약관' })).toHaveAttribute('href', '/terms');
    await page.getByRole('link', { name: '개인정보처리방침' }).click();
    await expect(page).toHaveURL(/\/privacy$/);
    await page.getByRole('link', { name: '이용약관' }).click();
    await expect(page).toHaveURL(/\/terms$/);
    guest = false;
    await page.getByRole('link', { name: '홈으로', exact: true }).first().click();
    await expect(nav.getByRole('link', { name: '내 여행' })).toHaveAttribute('href', '/app/trips');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });

  test('메인과 로그인에서 로고 크기와 위치를 맞춘다', async ({ page }) => {
    for (const width of [320, 381, 490, 491, 740, 741, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');
      const mark = page.locator('header a[href="/"] > span[aria-hidden="true"]');
      const home = await mark.boundingBox();
      expect(home?.width).toBe(32);
      await page.getByRole('navigation', { name: '메인 메뉴' }).getByRole('link', { name: '로그인' }).click();
      await expect(page).toHaveURL(/\/login$/);
      await expect(page.getByRole('link', { name: 'SHG trip 홈으로 이동' })).toBeVisible();
      expect(await mark.boundingBox()).toEqual(home);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });

  test('공개 코스·약관·새 여행에서 헤더의 로고 위치와 크기가 유지된다', async ({ page }) => {
    const mark = page.locator('header a[href="/"] > span[aria-hidden="true"]');
    const paths = ['/', '/trips', '/trips/seoul', '/trips/gangneung/1night-2days-ocean-cafe', '/terms', '/privacy', '/app/trips/new'];
    await page.route('**/api/auth/session', route => route.fulfill({
      json: { data: { isAuthenticated: true, user: { id: 1, guest: true } } },
    }));
    await page.route('**/api/proxy/trip-chats/current', route => route.fulfill({ json: { data: null } }));
    await page.route('**/api/proxy/itineraries/generation-quota', route => route.fulfill({
      json: { data: { guest: true, used: 0, remaining: 5, limit: 5, blockedUntil: null } },
    }));
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 840 });
      let first;
      for (const path of paths) {
        await page.goto(path, { waitUntil: 'domcontentloaded' });
        await expect(mark).toBeVisible();
        first ??= await mark.boundingBox();
        expect(await mark.boundingBox(), path + ' ' + width).toEqual(first);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      }
    }
  });

  test('로그인 취소와 연결 실패 후에도 돌아갈 화면을 유지하고 다시 시도한다', async ({ page }) => {
    await page.route('**/api/auth/oauth-state', route => route.fulfill({ status: 503, json: {} }));
    await page.goto('/login?error=denied&returnTo=%2Fapp%2Ftrips%2Fnew');
    const alert = page.getByRole('main').getByRole('alert');
    await expect(alert).toContainText('로그인이 취소되었습니다');
    await expect(page).not.toHaveURL(/error=/);
    expect(new URL(page.url()).searchParams.get('returnTo')).toBe('/app/trips/new');
    await alert.getByRole('button', { name: '닫기' }).click();
    for (const name of ['카카오로 계속하기', 'Google로 계속하기', '네이버로 계속하기']) {
      const provider = page.getByRole('button', { name });
      await provider.click();
      await expect(alert).toContainText('연결하지 못했습니다');
      await expect(provider).toBeEnabled();
      await expect(page).toHaveURL(/\/login/);
    }
    await page.getByRole('link', { name: 'SHG trip 홈으로 이동' }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  for (const [name, host] of [
    ['카카오', 'kauth.kakao.com'],
    ['Google', 'accounts.google.com'],
    ['네이버', 'nid.naver.com'],
  ]) {
    test(`${name} 로그인은 인증 요청을 한 번 보내고 제공자 화면으로 이동한다`, async ({ page }) => {
      let calls = 0;
      await page.route('**/api/auth/oauth-state', route => {
        calls++;
        expect(route.request().postDataJSON()).toEqual({ purpose: 'login' });
        return route.fulfill({ json: { data: { state: 'fixture-state' } } });
      });
      // 실제 제공자와 통신하지 않고 이동 URL과 중복 클릭 방지를 확인한다.
      await page.route(`https://${host}/**`, route => route.fulfill({ contentType: 'text/html', body: 'OK' }));
      await page.goto('/login');
      const button = page.getByRole('button', { name: `${name}로 계속하기` });
      await button.evaluate(el => { el.click(); el.click(); });
      await expect(page).toHaveURL(url => url.hostname === host && url.searchParams.get('state') === 'fixture-state');
      expect(calls).toBe(1);
    });
  }

  test('회원 전용 화면(온보딩)은 세션 없이 /login으로 보낸다', async ({ page }) => {
    await page.goto('/onboarding');
    await expect(page).toHaveURL(/\/login/);
  });

  test('/app은 여행 목록으로 보낸다', async ({ request }) => {
    const res = await request.get('/app', { maxRedirects: 0 });
    expect(res.status()).toBe(307);
    expect(res.headers().location).toBe('/app/trips');
  });

  test('옛 /main 주소는 쿼리를 유지한 채 새 주소로 영구 이동한다', async ({ request }) => {
    const cases: Array<[string, string]> = [
      ['/main', '/app/trips'],
      ['/main/my-trips', '/app/trips'],
      ['/main/plan/new?focus=CITY', '/app/trips/new?focus=CITY'],
      ['/main/itinerary/loading', '/app/trips/generating'],
      ['/main/itinerary/42', '/app/trips/42'],
      ['/main/whatever', '/app/trips'],
    ];
    for (const [from, to] of cases) {
      const res = await request.get(from, { maxRedirects: 0 });
      expect(res.status(), from).toBe(308);
      expect(res.headers().location, from).toBe(to);
    }
  });

  test('검토 중인 코스는 안내를 위에 한 번만 보인다', async ({ page }) => {
    await page.goto('/trips/busan');
    await expect(page.locator('body')).not.toContainText('이동 정보 확인 필요');
  });
});
