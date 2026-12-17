import fs from 'node:fs';
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import type { AlternativePreview, ItineraryStep } from '../../lib/types/itinerary';
import type { ApiResponse } from '../../lib/data/itineraryService';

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

async function stepsFor(page: Page, id: number): Promise<ItineraryStep[]> {
  return page.evaluate(async (tripId) => {
    const res = await fetch(`/api/proxy/itineraries/${tripId}`, { credentials: 'include' });
    return (await res.json()).data.steps;
  }, id);
}

function card(page: Page, stepId: number) {
  return page.locator(`[data-step-id="${stepId}"]`);
}

async function assertDayTimes(page: Page, steps: ItineraryStep[], day: number) {
  const scheduled = steps.filter((s) => s.dayNumber === day);
  if (process.env.E2E_REQUIRE_ROUTING === 'true') {
    const real = scheduled.filter((s) => s.transportationRoute?.status === 'FOUND'
      && s.transportationRoute.legs.length > 0);
    expect(real.length, `${day}일차 편집 후 저장된 경로`).toBeGreaterThan(0);
  }
  for (const [i, step] of scheduled.entries()) {
    expect(step.startTime).toBeTruthy();
    expect(step.endTime).toBeTruthy();
    await expect(card(page, step.id)).toContainText(`${step.startTime} - ${step.endTime}`);
    if (i > 0) {
      const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
      expect(toMinutes(step.startTime!) - toMinutes(scheduled[i - 1].endTime!))
        .toBeGreaterThanOrEqual(step.transportationDuration ?? 0);
    }
  }
}

async function swapThroughScreen(page: Page, id: number, step: ItineraryStep) {
  const stepCard = card(page, step.id);
  await stepCard.getByRole('button', { name: /대안 \d+개/ }).click();
  const dialog = page.getByRole('dialog', { name: '방문 장소 변경' });
  for (const [index, option] of step.alternatives.entries()) {
    const previewed = page.waitForResponse((res) => res.request().method() === 'GET'
      && new URL(res.url()).pathname.endsWith(`/steps/${step.id}/alternatives/${option.id}/preview`));
    await stepCard.locator('button[aria-haspopup="dialog"]').nth(index).click();
    const previewResponse = await previewed;
    expect(previewResponse.ok()).toBe(true);
    const { data: preview } = (await previewResponse.json()) as ApiResponse<AlternativePreview>;
    if (preview.blockedReason || preview.alreadyOnDay != null) {
      await dialog.getByRole('button', { name: '취소' }).click();
      continue;
    }
    const saved = page.waitForResponse((res) => res.request().method() === 'PATCH'
      && new URL(res.url()).pathname.endsWith(`/steps/${step.id}/select-alternative`));
    await dialog.getByRole('button', { name: '바꾸기' }).click();
    expect((await saved).ok()).toBe(true);
    const selected = option.place;
    await expect(stepCard.getByRole('heading')).toHaveText(selected.nameKo || selected.name);
    const now = await stepsFor(page, id);
    expect(now.find((s) => s.id === step.id)?.place?.id).toBe(selected.id);
    await assertDayTimes(page, now, step.dayNumber);
    return;
  }
  throw new Error(`${step.place?.name}의 방문 가능한 대안을 찾지 못했습니다.`);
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
    if (process.env.E2E_MEASURE_ROUTING === 'true') {
      page.on('response', async (response) => {
        const request = response.request();
        if (!['PATCH', 'POST', 'DELETE'].includes(request.method())
          || !new URL(response.url()).pathname.includes('/steps')) return;
        await response.finished();
        const { responseEnd } = request.timing();
        const body = await response.json();
        const steps = (body.data?.steps ?? []) as ItineraryStep[];
        console.info('EDIT_ROUTE', JSON.stringify({
          method: request.method(), operation: new URL(response.url()).pathname,
          ms: responseEnd, status: response.status(),
          legs: steps.filter((step) => step.transportationMode).map((step) => ({
            id: step.id, place: step.place?.name, day: step.dayNumber, start: step.startTime, end: step.endTime,
            minutes: step.transportationDuration, mode: step.transportationMode, status: step.transportationRoute?.status ?? 'ESTIMATE_ONLY',
            provider: step.transportationRoute?.provider, reason: step.transportationRoute?.note,
          })),
        }));
      });
    }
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
      return (await res.json()).data as {
        steps: Array<{ place: { name: string } | null; dayNumber: number }>; costSummary: unknown;
      };
    }, id);
    expect(itinerary.steps.length).toBeGreaterThan(3);
    const firstPlace = itinerary.steps.find((s) => s.place)?.place?.name;
    expect(firstPlace).toBeTruthy();
    await expect(page.getByText(firstPlace!, { exact: false }).first()).toBeVisible();

    const after = await quota(page);
    expect(after.used).toBe(before.used + 1);
    expect(after.remaining).toBe(before.remaining - 1);

    const initial = await stepsFor(page, id);
    if (process.env.E2E_REQUIRE_ROUTING === 'true') {
      expect(initial.some((s) => s.transportationRoute?.provider?.startsWith('otp-')
        && s.transportationRoute.legs.some((leg) => ['BUS', 'RAIL', 'SUBWAY'].includes(leg.mode)))).toBe(true);
    }
    await page.getByRole('button', { name: '일정 확정', exact: true }).filter({ visible: true }).click();
    await page.getByRole('dialog', { name: '일정 확정' })
      .getByRole('button', { name: '확정', exact: true }).click();
    await expect(page.getByText('확정됨', { exact: true })).toBeVisible();
    const lodging = initial.find((s) => s.place?.category.includes('Lodging') && s.alternatives.length > 0);
    expect(lodging).toBeTruthy();
    await swapThroughScreen(page, id, lodging!);

    await page.getByRole('button', { name: '일정 더보기' }).click();
    await page.getByRole('button', { name: '일정 편집' }).click();
    const move = page.getByLabel('다른 날로 옮기기').first();
    await expect(move).toBeVisible();
    const moved = page.waitForResponse((res) => res.request().method() === 'PATCH' && res.url().endsWith('/move'));
    await move.selectOption({ index: 1 });
    expect((await moved).ok()).toBe(true);
    await expect.poll(async () => (await page.evaluate(async (tripId) => {
      const res = await fetch(`/api/proxy/itineraries/${tripId}`, { credentials: 'include' });
      return (await res.json()).data.steps as Array<{ dayNumber: number }>;
    }, id)).filter((s) => s.dayNumber === 1).length).toBeLessThan(
      itinerary.steps.filter((s) => s.dayNumber === 1).length);

    const before2 = (await page.evaluate(async (tripId) => {
      const res = await fetch(`/api/proxy/itineraries/${tripId}`, { credentials: 'include' });
      return (await res.json()).data.steps as Array<{ dayNumber: number }>;
    }, id)).length;
    await page.getByLabel('넣을 장소 이름').fill(process.env.E2E_ADD_KEYWORD ?? '카페');
    await page.getByRole('button', { name: '찾기' }).click();
    const add = page.getByRole('button', { name: '넣기' }).first();
    await expect(add).toBeVisible({ timeout: 15_000 });
    const inserted = page.waitForResponse((res) => res.request().method() === 'POST' && new URL(res.url()).pathname.endsWith('/steps'));
    await add.click();
    expect((await inserted).ok()).toBe(true);
    await expect.poll(async () => (await page.evaluate(async (tripId) => {
      const res = await fetch(`/api/proxy/itineraries/${tripId}`, { credentials: 'include' });
      return (await res.json()).data.steps as unknown[];
    }, id)).length).toBe(before2 + 1);
    const added = (await stepsFor(page, id)).find((s) => !initial.some((i) => i.id === s.id));
    expect(added).toBeTruthy();
    await assertDayTimes(page, await stepsFor(page, id), 1);
    await card(page, added!.id).locator('xpath=../..').getByRole('button', { name: '장소 삭제' }).click();
    const deleted = page.waitForResponse((res) => res.request().method() === 'DELETE' && new URL(res.url()).pathname.endsWith(`/steps/${added!.id}`));
    await page.getByRole('dialog', { name: '일정에서 이 장소를 뺄까요?' }).getByRole('button', { name: '삭제' }).click();
    expect((await deleted).ok()).toBe(true);
    await expect(card(page, added!.id)).toHaveCount(0);
    expect((await stepsFor(page, id)).some((s) => s.id === added!.id)).toBe(false);
    await assertDayTimes(page, await stepsFor(page, id), 1);

    await page.getByRole('tab', { name: /2일차/ }).click();
    const day2 = (await stepsFor(page, id)).filter((s) => s.dayNumber === 2);
    let updated: ItineraryStep[] | undefined;
    for (let index = day2.length - 2; index >= 0; index--) {
      const [moving, next] = day2.slice(index, index + 2);
      if (moving.fixed || next.fixed) continue;
      const handle = card(page, moving.id).locator('xpath=../..').getByRole('button', { name: '드래그로 순서 변경' });
      await handle.focus();
      await handle.press('Space');
      await expect(handle).toHaveAttribute('aria-pressed', 'true');
      await handle.press('ArrowDown');
      await expect(page.getByText(/번째 자리 위에 있어요/).last()).toContainText(`${index + 2}번째`);
      const reordered = page.waitForResponse((res) => res.request().method() === 'PATCH'
        && new URL(res.url()).pathname.endsWith('/steps/reorder'), { timeout: 30_000 });
      await handle.press('Space');
      const response = await reordered;
      const current = await stepsFor(page, id);
      const day = current.filter((step) => step.dayNumber === 2);
      const ids = day.map((step) => step.id);
      if (response.ok()) {
        expect(ids.indexOf(next.id)).toBeLessThan(ids.indexOf(moving.id));
        updated = current;
        break;
      }
      expect(response.status()).toBe(400);
      const { error } = (await response.json()) as ApiResponse<unknown>;
      if (!error?.message) throw new Error('서버가 실패 이유를 돌려주지 않았습니다.');
      await expect(page.getByText(error.message, { exact: true })).toBeVisible();
      expect(day.map(({ id, startTime, endTime }) => [id, startTime, endTime])).toEqual(
        day2.map(({ id, startTime, endTime }) => [id, startTime, endTime]));
    }
    if (!updated) throw new Error('실제 이동시간과 영업시간을 충족하는 순서 변경을 저장하지 못했습니다.');
    await assertDayTimes(page, updated, 2);

    await page.getByRole('button', { name: '편집 완료' }).click();
    const attraction = updated.find((s) => s.dayNumber === 2 && !s.fixed && s.alternatives.length > 0);
    expect(attraction).toBeTruthy();
    await swapThroughScreen(page, id, attraction!);

    const beforeBudget = await stepsFor(page, id);
    await page.getByRole('button', { name: '일정 더보기' }).click();
    await page.getByRole('button', { name: /제목·태그 편집/ }).click();
    const editor = page.getByRole('dialog', { name: '일정 편집' });
    await editor.getByLabel('일행 전체 예산 (원)').fill('320000');
    const saveBudget = page.waitForResponse((res) => res.request().method() === 'PUT'
      && res.url().endsWith(`/itineraries/${id}`));
    await editor.getByRole('button', { name: '저장' }).click();
    expect((await (await saveBudget).json()).data.totalBudget).toBe(320000);
    await page.reload();
    await expect(page.getByText('확정됨', { exact: true })).toBeVisible();
    await expect(page.getByText('320,000원', { exact: true }).first()).toBeVisible();
    expect((await stepsFor(page, id)).map((step) => step.id)).toEqual(beforeBudget.map((step) => step.id));

    const list = await page.evaluate(async () => {
      const res = await fetch('/api/proxy/itineraries', { credentials: 'include' });
      return (await res.json()).data.content as Array<{ id: number }>;
    });
    expect(list.map((t) => t.id)).toContain(id);
  });
});
