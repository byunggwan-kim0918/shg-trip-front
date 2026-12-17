import { authFetch } from '@/lib/api/fetchClient';
import type { AlternativePreview, Itinerary, ItinerarySummary, Place } from '@/lib/types/itinerary';

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  error: null | { code: string; message: string };
}

/** 비2xx 응답의 서버 메시지(ApiResponse.error.message). 본문이 없거나 JSON이 아니면 fallback. */
async function errorMessage(res: Response, fallback: string): Promise<string> {
  const body = (await res.json().catch(() => null)) as ApiResponse<unknown> | null;
  return body?.error?.message ?? fallback;
}

/** 스텝 편집 실패. 404·409는 다른 탭·기기에서 일정이 바뀌어 화면이 낡았다는 뜻이다. */
export class StepEditError extends Error {
  constructor(message: string, readonly stale: boolean) {
    super(message);
  }
}

async function stepEditError(res: Response, fallback: string): Promise<StepEditError> {
  return new StepEditError(await errorMessage(res, fallback), res.status === 404 || res.status === 409);
}

async function parseJson<T>(res: Response): Promise<T> {
  const body: ApiResponse<T> = await res.json();
  if (!body.success) {
    throw new Error(body.error?.message ?? '알 수 없는 오류가 발생했습니다.');
  }
  return body.data;
}

/** 생성 한도/차단 상태 (백엔드 GenerationQuotaResponse). 회원은 총횟수 한도가 없다. */
export interface GenerationQuota {
  guest: boolean;
  /** 비회원이 성공한 누적 생성 수. 회원은 0 */
  used: number;
  /** 비회원 누적 한도. 회원은 null */
  limit: number | null;
  /** 진행 중 생성을 뺀 비회원 남은 횟수. 회원은 null */
  remaining: number | null;
  blockedUntil: string | null;  // ISO. 검증 실패 차단 해제 시각
  /** 연속 요청 간격 때문에 다음 생성을 요청할 수 있는 시각(ISO). 바로 가능하면 null */
  nextAllowedAt?: string | null;
  /** 24시간 창에서 쿼터를 쓰지 않고 끝난 생성 수(조정 필요 저장·판정 거부). 백엔드 배포 전 응답엔 없다. */
  unbilledUsed?: number;
  unbilledLimit?: number;
  unbilledResetAt?: string | null;  // ISO. 미차감 창 리셋
}

/** 미차감 생성이 한도에 닿아 창이 끝날 때까지 생성이 막혔는지. */
export function isUnbilledBlocked(quota: GenerationQuota | null): boolean {
  return !!quota && quota.unbilledLimit != null && quota.unbilledLimit > 0
    && (quota.unbilledUsed ?? 0) >= quota.unbilledLimit;
}

/** GET /api/itineraries/generation-quota */
export async function fetchGenerationQuota(): Promise<GenerationQuota> {
  const res = await authFetch('/api/itineraries/generation-quota');
  if (!res.ok) throw new Error('생성 한도를 불러오지 못했습니다.');
  return parseJson<GenerationQuota>(res);
}

/** GET /api/itineraries/{id} */
export async function fetchItinerary(id: number, signal?: AbortSignal): Promise<Itinerary> {
  const res = await authFetch(`/api/itineraries/${id}`, { signal });
  if (!res.ok) throw new Error('일정을 불러오는데 실패했습니다.');
  return parseJson<Itinerary>(res);
}

/** GET /api/itineraries (페이지네이션) */
export async function fetchMyItineraries(page = 0, size = 20): Promise<PageResponse<ItinerarySummary>> {
  const res = await authFetch(`/api/itineraries?page=${page}&size=${size}`);
  if (!res.ok) throw new Error('일정 목록을 불러오는데 실패했습니다.');
  return parseJson<PageResponse<ItinerarySummary>>(res);
}

/** DELETE /api/itineraries/{id}. 204 No Content라 본문을 파싱하지 않는다. */
export async function deleteItinerary(id: number): Promise<void> {
  const res = await authFetch(`/api/itineraries/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(await errorMessage(res, '일정 삭제에 실패했습니다.'));
}

type EditRevision = Itinerary['revision'];

function validRevision(value: EditRevision): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 2_147_483_647;
}

async function writeStep(
  path: string,
  revision: EditRevision,
  method: 'POST' | 'PATCH' | 'DELETE',
  fallback: string,
  body?: object,
): Promise<Itinerary> {
  // 버전 도입 전 서버에만 기존 요청을 허용한다. 공유 응답의 null을 0으로 변환하지 않는다.
  if (revision !== undefined && !validRevision(revision)) {
    throw new StepEditError('편집할 수 있는 일정인지 다시 확인해 주세요.', false);
  }
  const url = revision === undefined ? path : path + '?expectedVersion=' + revision;
  const res = await authFetch(url, body
    ? { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    : { method });
  if (!res.ok) throw await stepEditError(res, fallback);
  const updated = await parseJson<Itinerary>(res);
  // 저장 응답에서 버전이 사라졌다면 다음 편집을 중단하고 재조회한다.
  if (revision !== undefined && !validRevision(updated.revision)) {
    throw new Error('저장 응답에서 일정 버전을 확인할 수 없습니다.');
  }
  return updated;
}

/** 서버가 보관한 직전 편집만 원복한다. 삭제나 재삽입으로 대체하지 않는다. */
export async function restoreLastEdit(id: number, revision: number): Promise<Itinerary> {
  if (!validRevision(revision)) throw new StepEditError('일정 버전을 다시 확인해 주세요.', true);
  const updated = await writeStep(`/api/itineraries/${id}/undo`, revision, 'POST', '이전 일정으로 되돌리지 못했어요.');
  if (updated.id !== id || !validRevision(updated.revision) || updated.revision <= revision) {
    throw new Error('복구 결과를 확인할 수 없습니다.');
  }
  return updated;
}

/** PATCH /api/itineraries/{id}/steps/{stepId}/select-alternative */
export function selectAlternative(
  itineraryId: number,
  stepId: number,
  alternativeId: number,
  revision: EditRevision,
): Promise<Itinerary> {
  return writeStep(
    `/api/itineraries/${itineraryId}/steps/${stepId}/select-alternative`,
    revision, 'PATCH', '대안 선택에 실패했습니다.', { alternativeId },
  );
}

/** GET /api/itineraries/{id}/steps/{stepId}/alternatives/{alternativeId}/preview */
export async function previewAlternative(
  itineraryId: number,
  stepId: number,
  alternativeId: number,
): Promise<AlternativePreview> {
  const res = await authFetch(
    `/api/itineraries/${itineraryId}/steps/${stepId}/alternatives/${alternativeId}/preview`,
  );
  if (!res.ok) throw await stepEditError(res, '바꾼 뒤 달라지는 점을 불러오지 못했습니다.');
  return parseJson<AlternativePreview>(res);
}

/**
 * PATCH /api/itineraries/{id}/steps/reorder
 * orderedStepIds는 해당 day 전체 스텝 id를 새 순서대로. 응답은 갱신된 전체 일정.
 */
export function reorderSteps(
  itineraryId: number,
  dayNumber: number,
  orderedStepIds: number[],
  revision: EditRevision,
): Promise<Itinerary> {
  return writeStep(
    `/api/itineraries/${itineraryId}/steps/reorder`,
    revision, 'PATCH', '순서 변경에 실패했습니다.', { dayNumber, orderedStepIds },
  );
}

/** DELETE /api/itineraries/{id}/steps/{stepId}. 응답은 갱신된 전체 일정. */
export function deleteStep(
  itineraryId: number,
  stepId: number,
  revision: EditRevision,
): Promise<Itinerary> {
  return writeStep(
    `/api/itineraries/${itineraryId}/steps/${stepId}`,
    revision, 'DELETE', '일정 삭제에 실패했습니다.',
  );
}

/** POST /api/itineraries/{id}/steps. 서버가 그날 덜 돌아가는 자리에 넣고 그날 시각을 다시 잰다. */
export function addStep(
  itineraryId: number,
  dayNumber: number,
  placeId: number,
  revision: EditRevision,
): Promise<Itinerary> {
  return writeStep(
    `/api/itineraries/${itineraryId}/steps`,
    revision, 'POST', '장소를 넣지 못했습니다.', { dayNumber, placeId },
  );
}

/** PATCH /api/itineraries/{id}/steps/{stepId}/move. 두 날의 시각을 서버가 다시 잰다. */
export function moveStep(
  itineraryId: number,
  stepId: number,
  toDay: number,
  revision: EditRevision,
): Promise<Itinerary> {
  return writeStep(
    `/api/itineraries/${itineraryId}/steps/${stepId}/move`,
    revision, 'PATCH', '다른 날로 옮기지 못했습니다.', { toDay },
  );
}

/** GET /api/places/search?keyword&lat&lng. 그날 동선 둘레에서 이름으로 찾는다. */
export async function searchPlacesNear(keyword: string, lat: number, lng: number, radiusKm: number): Promise<Place[]> {
  const q = new URLSearchParams({ keyword, lat: String(lat), lng: String(lng), radius: String(radiusKm), size: '10' });
  const res = await authFetch(`/api/places/search?${q.toString()}`);
  if (!res.ok) throw new Error(await errorMessage(res, '장소를 찾지 못했습니다.'));
  return (await parseJson<PageResponse<Place>>(res)).content;
}

/** PUT /api/itineraries/{id} */
export async function updateItinerary(
  id: number,
  payload: { title?: string | null; tags?: string[]; totalBudget?: number },
): Promise<Itinerary> {
  const res = await authFetch(`/api/itineraries/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await errorMessage(res, '일정 수정에 실패했습니다.'));
  return parseJson<Itinerary>(res);
}

/** 공유 링크 생성 응답 (백엔드 ShareLinkResponse). */
export interface ShareLink {
  shareToken: string;
  expiresAt: string; // OffsetDateTime → ISO 문자열
}

/** POST /api/itineraries/{id}/share. 토큰+만료를 발급한다. */
export async function shareItinerary(id: number): Promise<ShareLink> {
  const res = await authFetch(`/api/itineraries/${id}/share`, { method: 'POST' });
  if (!res.ok) throw new Error('공유 링크 생성에 실패했습니다.');
  return parseJson<ShareLink>(res);
}

/** POST /api/itineraries/{id}/finalize */
export async function finalizeItinerary(id: number): Promise<Itinerary> {
  const res = await authFetch(`/api/itineraries/${id}/finalize`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error(await errorMessage(res, '일정 확정에 실패했습니다.'));
  return parseJson<Itinerary>(res);
}

export interface PlacePhoto {
  url: string;
  credit?: string | null;
  license?: string | null;
  sourceUrl?: string | null;
}

export async function getPlacePhotos(id: number, signal: AbortSignal) {
  const res = await authFetch(`/api/places/${id}`, { signal });
  if (!res.ok) throw new Error('장소 사진을 불러오지 못했습니다.');
  return parseJson<Pick<Place, 'imageUrl' | 'imageCredit' | 'imageLicense' | 'imageSourceUrl'> & {
    images?: PlacePhoto[];
  }>(res);
}
