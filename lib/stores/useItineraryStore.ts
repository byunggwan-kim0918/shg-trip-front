import { editChanges, sameVisits, restorePoint, undoMessage, saveStepEdit, type SavedEdit, type StepEdit } from '@/lib/itinerary/stepEdit';
import { create } from 'zustand';
import type { Itinerary, ItinerarySummary, Place } from '@/lib/types/itinerary';
import { placeDescription } from '@/lib/utils/placeDescription';
import {
  fetchMyItineraries,
  fetchItinerary,
  selectAlternative,
  deleteItinerary,
  StepEditError,
  type PageResponse,
} from '@/lib/data/itineraryService';

const STALE_EDIT_MESSAGE = '다른 곳에서 일정이 바뀌었어요. 최신 내용으로 다시 불러왔어요.';

// 편집 시작 당시의 화면에만 응답을 적용한다. 같은 일정을 다시 연 경우도 다른 화면이다.
async function saveChange(id: number, edit: StepEdit | NonNullable<SavedEdit['undo']>): Promise<boolean> {
  const { getState, setState } = useItineraryStore;
  const { currentItinerary: trip, isEditingSteps, isSelectingAlternative, fillRevision } = getState();
  if (!trip || trip.id !== id || isEditingSteps || isSelectingAlternative) return false;
  const active = () => getState().currentItinerary?.id === id && getState().fillRevision === fillRevision;
  const undoing = edit.kind === 'restore';
  const selectedDay = getState().selectedDay;
  setState({ isEditingSteps: true, stepError: null });
  try {
    if (undoing) {
      const fresh = await fetchItinerary(id);
      if (!active()) return false;
      if (fresh.id !== id) return false;
      // 조회한 새 버전을 기존 작업에 붙이면 다른 편집을 덮어쓸 수 있다.
      if (trip.revision !== fresh.revision || !sameVisits(trip, fresh)) {
        setState(state => ({ ...replaceSnapshot(state, fresh), stepError: STALE_EDIT_MESSAGE }));
        return false;
      }
    }
    const { updated, saved } = await saveStepEdit(trip, edit, selectedDay);
    if (!active() || updated.id !== id) return false;
    let verified = updated;
    let message = saved.message;
    if (undoing) {
      const fresh = await fetchItinerary(id).catch(() => null);
      if (!active()) return false;
      if (!fresh || fresh.id !== id) {
        message = '저장 결과를 다시 확인하지 못했어요. 새로고침해 주세요.';
      } else {
        verified = fresh;
        if (!sameVisits(updated, fresh, 'read')) {
          message = '저장 직후 일정이 달라졌어요. 최신 내용을 다시 불러왔어요.';
        } else if (updated.revision !== fresh.revision) {
          message = '저장 후 일정 버전이 바뀌었어요. 최신 내용을 확인해 주세요.';
        } else {
          message = undoMessage(edit.target, fresh);
        }
      }
    }
    const focus = verified.steps.find(step => step.id === saved.focusId);
    setState(state => ({
      ...replaceSnapshot(state, verified),
      savedEdit: {
        ...saved, message,
        changes: editChanges(trip, verified, edit.kind === 'delete' ? edit.id : undefined),
      },
      expandedStepId: null,
      selectedStepId: focus?.id ?? null, selectedDay: undoing ? edit.day : focus?.dayNumber ?? state.selectedDay,
    }));
    return true;
  } catch (error) {
    if (undoing && active()) setState({ savedEdit: null });
    await refreshEditError(error, id, fillRevision, 'stepError');
    return false;
  } finally {
    setState({ isEditingSteps: false });
  }
}

async function refreshEditError(error: unknown, id: number, revision: number,
  key: 'stepError' | 'alternativeError') {
  const { getState, setState } = useItineraryStore;
  const active = () => getState().currentItinerary?.id === id && getState().fillRevision === revision;
  if (!active()) return;
  const message = error instanceof StepEditError ? error.message : '저장 여부를 확인하지 못했어요. 다시 불러와 확인해 주세요.';
  // 응답을 받기 전에 연결이 끊기면 서버에 이미 저장됐을 수 있다.
  if (!(error instanceof StepEditError) || error.stale) {
    try {
      const fresh = await fetchItinerary(id);
      if (active() && fresh.id === id) {
        setState(state => ({ ...replaceSnapshot(state, fresh), expandedStepId: null, selectedStepId: null,
          [key]: (error instanceof StepEditError ? STALE_EDIT_MESSAGE : '저장 결과를 확인할 수 없어 최신 일정을 다시 불러왔어요.') }));
      }
      return;
    } catch { /* 재조회 실패 시 마지막으로 확인한 일정을 유지한다. */ }
  }
  if (active()) setState({ [key]: message });
}

/**
 * 목록을 무엇으로 보여줄 수 있는지. idle·loading은 아직 보여줄 목록이 없고, error는 실패해서 보여줄 목록이 없다.
 * 한 번 성공한 뒤 다시 부르다 실패하면 success로 남겨 이전 목록을 그대로 보여준다.
 */
export type ListStatus = 'idle' | 'loading' | 'success' | 'error';

const ITINERARY_PAGE_SIZE = 20;

interface ItineraryPagination {
  older: ItinerarySummary[];
  nextPage: number | null;
  total: number;
  status: 'idle' | 'loading' | 'error';
}

let listRequest: Promise<void> | null = null;
let olderListRequest: Promise<void> | null = null;

interface ItineraryState {
  currentItinerary: Itinerary | null;
  /** 생성 완료에서 상세로 처음 넘어갈 때만 사진과 여행 정보를 펼친다. */
  newResultId: number | null;
  itineraries: ItinerarySummary[];
  itineraryPagination: ItineraryPagination;
  listStatus: ListStatus;
  selectedDay: number;
  selectedStepId: number | null;
  expandedStepId: number | null;
  /** 목록 요청이 진행 중. 이미 보여준 목록을 새로 고칠 때도 true다. */
  isLoading: boolean;
  isDeleting: boolean;
  isSelectingAlternative: boolean;
  alternativeError: string | null;
  /** 편집 진행 중. 중복 요청 가드. */
  isEditingSteps: boolean;
  stepError: string | null;
  savedEdit: SavedEdit | null;
  loadingProgress: number; // 0-100
  /** story가 비동기로 채워지는 중인지. 상세 페이지 폴링이 제어한다. */
  storyPending: boolean;
  /** 지금 보는 일정의 제목을 이 화면에서 고쳤는지. 고친 뒤에는 재조회 응답이 제목을 바꾸지 않는다. */
  titleEdited: boolean;
  fillRevision: number;
}

interface ItineraryActions {
  setCurrentItinerary: (itinerary: Itinerary, source?: 'generated') => void;
  markResultSeen: (id: number) => void;
  /** 제목·태그 저장 응답을 반영한다. 제목을 바꿨으면 그 전에 읽은 재조회 응답이 늦게 와도 되돌리지 않는다. */
  applyInfoEdit: (itinerary: Itinerary) => void;
  /** 보고 있는 day/확장 상태를 유지한 채 일정 데이터만 교체한다. */
  refreshCurrentItinerary: (itinerary: Itinerary) => void;
  /** 같은 편집 시점에서 읽은 보강 응답을 받아들였는지 반환한다. */
  applyAsyncFill: (fresh: Itinerary, revision: number) => boolean;
  /** 재조회를 끝낸 뒤 남은 보강 대기 표시를 거둔다. 보강이 늦어지면 소개 자리는 원래 설명으로 돌아간다. */
  settleEnriching: () => void;
  setSelectedDay: (day: number) => void;
  setSelectedStep: (stepId: number | null) => void;
  toggleExpandStep: (stepId: number) => void;
  selectAlternativeStep: (itineraryId: number, stepId: number, alternativeId: number) => Promise<void>;
  clearAlternativeError: () => void;
  /** 대안 미리보기 실패를 대안 선택 실패와 같은 알림으로 보이고, 화면이 낡았으면 다시 불러온다. */
  reportAlternativeError: (e: unknown, itineraryId: number) => Promise<void>;
  /** 낙관 반영 후 서버 확정, 실패 시 스냅샷 롤백. */
  reorderStepsAction: (itineraryId: number, dayNumber: number, orderedStepIds: number[]) => Promise<void>;
  deleteStepAction: (itineraryId: number, stepId: number) => Promise<void>;
  /** @returns 넣었으면 true. 실패 사유는 stepError로 알린다. */
  addStepAction: (itineraryId: number, dayNumber: number, placeId: number) => Promise<boolean>;
  moveStepAction: (itineraryId: number, stepId: number, toDay: number) => Promise<void>;
  undoStepEdit: () => Promise<void>;
  clearStepError: () => void;
  setLoading: (loading: boolean) => void;
  setLoadingProgress: (progress: number) => void;
  setStoryPending: (pending: boolean) => void;
  loadItineraries: () => Promise<void>;
  loadOlderItineraries: () => Promise<void>;
  /** 중복 클릭은 isDeleting으로 무시한다. */
  removeItinerary: (id: number) => Promise<void>;
  /** 상세에서 바꾼 제목·태그·상태를 목록용 요약에도 반영 */
  patchItinerarySummary: (id: number, patch: Partial<ItinerarySummary>) => void;
}

// story 저장은 일정 버전을 올리지 않으므로 조회 시작 시점과 로컬 편집 완료를 직접 대조한다.
function replaceSnapshot(state: ItineraryState, currentItinerary: Itinerary) {
  return { currentItinerary, savedEdit: null, stepError: null, alternativeError: null, fillRevision: state.fillRevision + 1 };
}

function patchListSummary(state: ItineraryState, id: number, patch: Partial<ItinerarySummary>) {
  const update = (item: ItinerarySummary) => item.id === id ? { ...item, ...patch } : item;
  return {
    itineraries: state.itineraries.map(update),
    itineraryPagination: { ...state.itineraryPagination, older: state.itineraryPagination.older.map(update) },
  };
}

function applyFirstItineraryPage(state: ItineraryState, page: PageResponse<ItinerarySummary>) {
  const { itineraries, itineraryPagination } = state;
  // 목록 앞부분이 바뀌면 서버의 페이지 경계도 바뀐다.
  const samePage = itineraryPagination.total === page.totalElements &&
    itineraries.length === page.content.length &&
    itineraries.every((item, index) => item.id === page.content[index].id);
  return {
    itineraries: page.content,
    listStatus: 'success' as const,
    itineraryPagination: samePage ? itineraryPagination : {
      older: [],
      nextPage: page.totalPages > 1 ? 1 : null,
      total: page.totalElements,
      status: 'idle' as const,
    },
  };
}

/**
 * 재조회로 받은 장소의 비동기 채움 필드. 출처는 사진에 딸려 있어 사진이 바뀔 때만 함께 바꾼다.
 * 이름·소개는 비어 있을 때만 채워 이미 읽고 있는 글이 바뀌지 않는다.
 */
function fillPlace(cur: Place, fresh: Place): Place {
  const image = fresh.imageUrl
    ? {
        imageUrl: fresh.imageUrl,
        imageCredit: fresh.imageCredit,
        imageLicense: fresh.imageLicense,
        imageSourceUrl: fresh.imageSourceUrl,
      }
    : {};
  return {
    ...cur,
    ...image,
    nameKo: cur.nameKo?.trim() ? cur.nameKo : fresh.nameKo ?? cur.nameKo,
    description: placeDescription(cur) ? cur.description : fresh.description ?? cur.description,
  };
}

export const useItineraryStore = create<ItineraryState & ItineraryActions>((set, get) => ({
  currentItinerary: null,
  newResultId: null,
  itineraries: [],
  itineraryPagination: { older: [], nextPage: null, total: 0, status: 'idle' },
  listStatus: 'idle',
  selectedDay: 1,
  selectedStepId: null,
  expandedStepId: null,
  isLoading: false,
  isDeleting: false,
  isSelectingAlternative: false,
  alternativeError: null,
  isEditingSteps: false,
  stepError: null,
  savedEdit: null,
  loadingProgress: 0,
  storyPending: false,
  titleEdited: false,
  fillRevision: 0,

  setCurrentItinerary: (itinerary, source) =>
    set((state) => ({
      ...replaceSnapshot(state, itinerary),
      selectedDay: 1,
      selectedStepId: null,
      expandedStepId: null,
      newResultId: source === 'generated' ? itinerary.id : null,
      titleEdited: state.currentItinerary?.id === itinerary.id && state.titleEdited,
      // 목록을 읽은 뒤에 이야기가 끝나면 목록에는 임시 제목이 남아 있다.
      ...patchListSummary(state, itinerary.id, { title: itinerary.title }),
    })),

  markResultSeen: (id) =>
    set((state) => state.newResultId === id ? { newResultId: null } : state),

  applyInfoEdit: (itinerary) =>
    set((state) => ({
      ...replaceSnapshot(state, itinerary),
      titleEdited: state.titleEdited || itinerary.title !== state.currentItinerary?.title,
    })),

  refreshCurrentItinerary: (itinerary) =>
    set((state) => replaceSnapshot(state, itinerary)),

  applyAsyncFill: (fresh, revision) => {
    const state = get();
    const cur = state.currentItinerary;
    if (!cur || cur.id !== fresh.id || revision !== state.fillRevision ||
        state.isEditingSteps || state.isSelectingAlternative ||
        cur.startDate !== fresh.startDate || cur.endDate !== fresh.endDate) return false;

    const freshById = new Map(fresh.steps.map((step) => [step.id, step]));
    // 서버 이야기는 날짜와 장소에 붙는다. 이전 구성의 완료 상태와 제목도 함께 건너뛴다.
    if (cur.steps.length !== fresh.steps.length || cur.steps.some((step) => {
      const incoming = freshById.get(step.id);
      return !incoming || incoming.dayNumber !== step.dayNumber ||
        incoming.stepOrder !== step.stepOrder || incoming.place?.id !== step.place?.id ||
        incoming.startTime !== step.startTime || incoming.endTime !== step.endTime;
    })) return false;

    if ((cur.storyStatus === 'DONE' || cur.storyStatus === 'FAILED') &&
        fresh.storyStatus === 'PENDING') return false;

    const steps = cur.steps.map((step) => {
      const incoming = freshById.get(step.id)!;
      if (!step.place || !incoming.place) return step;
      return {
        ...step,
        // 비동기 저장은 새 문장만 쓴다. 편집 응답의 null은 스냅샷 교체에서 그대로 반영한다.
        notes: incoming.notes ?? step.notes,
        place: fillPlace(step.place, incoming.place),
      };
    });
    const storyStatus = fresh.storyStatus ?? cur.storyStatus;
    const title = cur.storyStatus === 'PENDING' && storyStatus === 'DONE' && fresh.title && !state.titleEdited
      ? fresh.title : cur.title;
    const cover = fresh.coverImage
      ? {
          coverImage: fresh.coverImage,
          coverImageCredit: fresh.coverImageCredit,
          coverImageLicense: fresh.coverImageLicense,
          coverImageSourceUrl: fresh.coverImageSourceUrl,
        }
      : {};
    set({
      currentItinerary: {
        ...cur,
        title,
        ...cover,
        steps,
        enrichingPlaceIds: fresh.enrichingPlaceIds ?? cur.enrichingPlaceIds,
        storyStatus,
      },
      ...(title !== cur.title && patchListSummary(state, cur.id, { title })),
    });
    return true;
  },

  settleEnriching: () =>
    set((state) => (state.currentItinerary
      ? { currentItinerary: { ...state.currentItinerary, enrichingPlaceIds: [] } }
      : {})),

  setSelectedDay: (day) => set({ selectedDay: day, selectedStepId: null }),

  setSelectedStep: (stepId) => set({ selectedStepId: stepId }),

  toggleExpandStep: (stepId) =>
    set((state) => ({
      expandedStepId: state.expandedStepId === stepId ? null : stepId,
    })),

  selectAlternativeStep: async (itineraryId, stepId, alternativeId) => {
    const state = useItineraryStore.getState();
    if (state.isSelectingAlternative || state.isEditingSteps || state.currentItinerary?.id !== itineraryId) return;
    const before = state.currentItinerary;
    set({ isSelectingAlternative: true, alternativeError: null });
    try {
      const updated = await selectAlternative(itineraryId, stepId, alternativeId, before.revision);
      set((current) => current.fillRevision === state.fillRevision && updated.id === itineraryId
        ? {
          ...replaceSnapshot(current, updated), expandedStepId: null,
          savedEdit: { message: '대안으로 변경했어요.', undo: restorePoint(before, updated, state.selectedDay),
            changes: editChanges(before, updated) },
        } : current);
    } catch (e) {
      await refreshEditError(e, itineraryId, state.fillRevision, 'alternativeError');
    } finally {
      set({ isSelectingAlternative: false });
    }
  },

  reorderStepsAction: async (id, day, ids) => { await saveChange(id, { kind: 'reorder', day, ids }); },
  deleteStepAction: async (id, stepId) => { await saveChange(id, { kind: 'delete', id: stepId }); },
  addStepAction: (id, day, placeId) => saveChange(id, { kind: 'add', day, placeId }),
  moveStepAction: async (id, stepId, day) => { await saveChange(id, { kind: 'move', id: stepId, day }); },
  undoStepEdit: async () => {
    const { savedEdit, currentItinerary } = get();
    if (savedEdit?.undo && currentItinerary) await saveChange(currentItinerary.id, savedEdit.undo);
  },

  clearStepError: () => set({ stepError: null }),

  setLoading: (loading) => set({ isLoading: loading }),

  clearAlternativeError: () => set({ alternativeError: null }),

  reportAlternativeError: async (e, itineraryId) => {
    await refreshEditError(e, itineraryId, get().fillRevision, 'alternativeError');
  },

  setLoadingProgress: (progress) => set({ loadingProgress: Math.max(0, Math.min(100, progress)) }),

  setStoryPending: (pending) => set({ storyPending: pending }),

  loadItineraries: (): Promise<void> => {
    // 목록 조회가 겹치면 같은 최신 목록을 공유한다.
    if (listRequest) return listRequest;
    if (olderListRequest) return olderListRequest.then(() => get().loadItineraries());
    const hadList = get().listStatus === 'success';
    set({ isLoading: true, ...(hadList ? {} : { listStatus: 'loading' as const }) });
    listRequest = fetchMyItineraries(0, ITINERARY_PAGE_SIZE)
      .then((page) => set((state) => applyFirstItineraryPage(state, page)))
      .catch(() => {
        if (!hadList) set({ listStatus: 'error' });
      })
      .finally(() => {
        listRequest = null;
        set({ isLoading: false });
      });
    return listRequest;
  },

  loadOlderItineraries: async () => {
    if (olderListRequest) return olderListRequest;
    const { itineraryPagination, isDeleting } = get();
    const { nextPage } = itineraryPagination;
    if (listRequest || isDeleting || nextPage === null) return;
    set({ itineraryPagination: { ...itineraryPagination, status: 'loading' } });
    olderListRequest = fetchMyItineraries(nextPage, ITINERARY_PAGE_SIZE)
      .then(async (page) => {
        if (page.totalElements !== itineraryPagination.total) {
          // 새 일정이 들어오거나 삭제되면 이전 페이지 위치로 조회한 응답을 붙이지 않는다.
          const firstPage = await fetchMyItineraries(0, ITINERARY_PAGE_SIZE);
          set((state) => applyFirstItineraryPage(state, firstPage));
          return;
        }
        set((state) => {
          const existing = new Set([...state.itineraries, ...state.itineraryPagination.older].map((item) => item.id));
          return {
            itineraryPagination: {
              older: [...state.itineraryPagination.older, ...page.content.filter((item) => !existing.has(item.id))],
              nextPage: nextPage + 1 < page.totalPages ? nextPage + 1 : null,
              total: page.totalElements,
              status: 'idle',
            },
          };
        });
      })
      .catch(() => set((state) => ({ itineraryPagination: { ...state.itineraryPagination, status: 'error' } })))
      .finally(() => {
        olderListRequest = null;
        set((state) => state.itineraryPagination.status === 'loading'
          ? { itineraryPagination: { ...state.itineraryPagination, status: 'idle' } }
          : state);
      });
    return olderListRequest;
  },

  removeItinerary: async (id) => {
    if (get().isDeleting) return;
    set({ isDeleting: true });
    try {
      await deleteItinerary(id);
      // 먼저 시작한 조회가 삭제한 일정을 목록에 다시 넣지 않게 한다.
      await (listRequest ?? olderListRequest);
      set((state) => ({
        itineraries: state.itineraries.filter((item) => item.id !== id),
        itineraryPagination: {
          ...state.itineraryPagination,
          older: state.itineraryPagination.older.filter((item) => item.id !== id),
        },
      }));
      await get().loadItineraries();
    } finally {
      set({ isDeleting: false });
    }
  },

  patchItinerarySummary: (id, patch) => set((state) => patchListSummary(state, id, patch)),
}));
