import fs from 'node:fs';
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';

/**
 * @replay: LLM 없이 실제 생성 흐름을 끝까지 돈다. 백엔드를 `llm-replay` 프로필로 띄워야 한다
 * (shg-trip-back/docs/guest-access.md "LLM 없는 생성 흐름 검증"). 입장 예약·장소 연결·시각 확정·저장·SSE·횟수 확정·화면 표시는 실제 코드다.
 * 기록 파일은 E2E_REPLAY_RECORD(기본 ../eval-records/b43/r10/g0003.json)의 request를 그대로 보낸다.
 */
const RECORD = process.env.E2E_REPLAY_RECORD
  ?? path.resolve(process.cwd(), '../eval-records/b43/r10/g0003.json');

function recordedRequest(): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(RECORD, 'utf8')).request;
}

async function quota(page: Page) {
  return page.evaluate(async () => {
    const res = await fetch('/api/proxy/itineraries/generation-quota', { credentials: 'include' });
    return (await res.json()).data as { guest: boolean; used: number; remaining: number; nextAllowedAt: string | null };
  });
}

async function generate(page: Page, body: Record<string, unknown>, key: string) {
  return page.evaluate(async ({ body, key }) => {
    const res = await fetch('/api/proxy/itineraries/generate', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    return { status: res.status, retryAfter: res.headers.get('retry-after'), jobId: json?.data?.jobId as string | undefined,
      code: json?.error?.code as string | undefined };
  }, { body, key });
}

test.describe('@replay guest generation without LLM', () => {
  test('비회원 생성 성공 → 결과 저장 → 횟수 확정 → 결과 화면', async ({ page }) => {
    test.setTimeout(150_000);
    await page.goto('/app/trips/new');
    await expect(page.getByRole('link', { name: '로그인' }).first()).toBeVisible();
    const before = await quota(page);
    expect(before.guest).toBe(true);

    const key = `replay-${Date.now()}`;
    const started = await generate(page, recordedRequest(), key);
    expect(started.status, JSON.stringify(started)).toBe(200);
    const again = await generate(page, recordedRequest(), key);
    expect(again.jobId).toBe(started.jobId);
    const tooSoon = await generate(page, recordedRequest(), `${key}-2`);
    expect(tooSoon.status).toBe(429);
    expect(tooSoon.code).toBe('PLANNING_016');
    expect(Number(tooSoon.retryAfter)).toBeGreaterThan(0);

    await page.evaluate((jobId) => {
      sessionStorage.setItem('shg.newTripJob', JSON.stringify({ jobId, days: 2 }));
    }, started.jobId);
    await page.goto('/app/trips/generating');
    await page.waitForURL(/\/app\/trips\/\d+$/, { timeout: 120_000 });

    const id = Number(new URL(page.url()).pathname.split('/').pop());
    const itinerary = await page.evaluate(async (tripId) => {
      const res = await fetch(`/api/proxy/itineraries/${tripId}`, { credentials: 'include' });
      return (await res.json()).data as { steps: Array<{ place: { name: string } | null }>; costSummary: unknown };
    }, id);
    expect(itinerary.steps.length).toBeGreaterThan(3);
    const firstPlace = itinerary.steps.find((s) => s.place)?.place?.name;
    expect(firstPlace).toBeTruthy();
    await expect(page.getByText(firstPlace!, { exact: false }).first()).toBeVisible();

    const after = await quota(page);
    expect(after.used).toBe(before.used + 1);
    expect(after.remaining).toBe(before.remaining - 1);

    const list = await page.evaluate(async () => {
      const res = await fetch('/api/proxy/itineraries', { credentials: 'include' });
      return (await res.json()).data.content as Array<{ id: number }>;
    });
    expect(list.map((t) => t.id)).toContain(id);
  });
});
