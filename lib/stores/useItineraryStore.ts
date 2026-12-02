import { create } from 'zustand';
import type { Itinerary, ItinerarySummary, Place } from '@/lib/types/itinerary';
import { placeDescription } from '@/lib/utils/placeDescription';
import {
  fetchMyItineraries,
  fetchItinerary,
  selectAlternative,
  deleteItinerary,
  reorderSteps,
  deleteStep,
  addStep,
  moveStep,
  StepEditError,
} from '@/lib/data/itineraryService';

const STALE_EDIT_MESSAGE = '다른 곳에서 일정이 바뀌었어요. 최신 내용으로 다시 불러왔어요.';

/** 낡은 화면에서 고른 편집이면 최신 일정을 다시 불러온다. 그대로 두면 이미 없는 스텝·대안을 계속 보여 준다. */
async function refreshIfStale(e: unknown, itineraryId: number, fallback: string): Promise<string> {
  if (!(e instanceof StepEditError) || !e.stale) return e instanceof Error ? e.message : fallback;
  try {
    const fresh = await fetchItinerary(itineraryId);
    if (useItineraryStore.getState().currentItinerary?.id === itineraryId) {
      useItineraryStore.setState({ currentItinerary: fresh, expandedStepId: null });
    }
    return STALE_EDIT_MESSAGE;
  } catch {
    return e.message;
  }
}

/** 응답 전까지 순서만 바꿔 보인다. 서버가 새 순서로 이동과 그날 시각을 다시 재 응답으로 덮는다. */
function reorderStepsLocally(
  itinerary: Itinerary,
  dayNumber: number,
  orderedStepIds: number[],
): Itinerary {
  const daySteps = itinerary.steps
    .filter((s) => s.dayNumber === dayNumber)
    .sort((a, b) => a.stepOrder - b.stepOrder);
  const slots = daySteps.map((s) => s.stepOrder);
  const newSlotById = new Map<number, number>();
  orderedStepIds.forEach((id, i) => newSlotById.set(id, slots[i]));
  return {
    ...itinerary,
    steps: itinerary.steps.map((s) => (newSlotById.has(s.id) ? { ...s, stepOrder: newSlotById.get(s.id)! } : s)),
  };
}

/**
 * 목록을 무엇으로 보여줄 수 있는지. idle·loading은 아직 보여줄 목록이 없고, error는 실패해서 보여줄 목록이 없다.
 * 한 번 성공한 뒤 다시 부르다 실패하면 success로 남겨 이전 목록을 그대로 보여준다.
 */
export type ListStatus = 'idle' | 'loading' | 'success' | 'error';

let listRequest: Promise<void> | null = null;

interface ItineraryState {
  currentItinerary: Itinerary | null;
  itineraries: ItinerarySummary[];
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
  loadingProgress: number; // 0-100
  /** story가 비동기로 채워지는 중인지. 상세 페이지 폴링이 제어한다. */
  storyPending: boolean;
  /** 지금 보는 일정의 제목을 이 화면에서 고쳤는지. 고친 뒤에는 재조회 응답이 제목을 바꾸지 않는다. */
  titleEdited: boolean;
}

interface ItineraryActions {
  setCurrentItinerary: (itinerary: Itinerary) => void;
  /** 제목·태그 저장 응답을 반영한다. 제목을 바꿨으면 그 전에 읽은 재조회 응답이 늦게 와도 되돌리지 않는다. */
  applyInfoEdit: (itinerary: Itinerary) => void;
  /** 보고 있는 day/확장 상태를 유지한 채 일정 데이터만 교체한다. */
  refreshCurrentItinerary: (itinerary: Itinerary) => void;
  /**
   * 폴링 전용 머지. 편집으로 바뀐 steps 순서·집합은 두고 id가 같은 스텝의 채움 필드만 덮어써
   * stale 폴링 응답이 편집 결과를 되돌리지 못하게 한다.
   */
  applyAsyncFill: (fresh: Itinerary) => void;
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
  clearStepError: () => void;
  setLoading: (loading: boolean) => void;
  setLoadingProgress: (progress: number) => void;
  setStoryPending: (pending: boolean) => void;
  loadItineraries: (size?: number) => Promise<void>;
  /** 중복 클릭은 isDeleting으로 무시한다. */
  removeItinerary: (id: number) => Promise<void>;
  /** 상세에서 바꾼 제목·태그·상태를 사이드바·목록용 요약에도 반영 */
  patchItinerarySummary: (id: number, patch: Partial<ItinerarySummary>) => void;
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

export const useItineraryStore = create<ItineraryState & ItineraryActions>((set) => ({
  currentItinerary: null,
  itineraries: [],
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
  loadingProgress: 0,
  storyPending: false,
  titleEdited: false,

  setCurrentItinerary: (itinerary) =>
    set((state) => ({
      currentItinerary: itinerary,
      selectedDay: 1,
      titleEdited: state.currentItinerary?.id === itinerary.id && state.titleEdited,
    })),

  applyInfoEdit: (itinerary) =>
    set((state) => ({
      currentItinerary: itinerary,
      selectedDay: 1,
      titleEdited: state.titleEdited || itinerary.title !== state.currentItinerary?.title,
    })),

  refreshCurrentItinerary: (itinerary) =>
    set(() => ({ currentItinerary: itinerary })),

  applyAsyncFill: (fresh) =>
    set((state) => {
      const cur = state.currentItinerary;
      if (!cur || cur.id !== fresh.id) return { currentItinerary: fresh };
      const freshById = new Map(fresh.steps.map((s) => [s.id, s]));
      const steps = cur.steps.map((s) => {
        const f = freshById.get(s.id);
        if (!f) return s; // 편집으로 삭제된/추가된 스텝은 현재 상태 유지
        // 순서(stepOrder)·시간·교통은 편집 반영 값을 보존하고 비동기 채움 필드만 덮어쓴다.
        const place = s.place && f.place && f.place.id === s.place.id ? fillPlace(s.place, f.place) : s.place;
        return { ...s, notes: f.notes ?? s.notes, place };
      });
      // 서버는 이야기를 끝낼 때 임시 제목을 바꾸므로 화면이 끝남을 처음 볼 때만 제목을 따른다.
      const storyFinished = cur.storyStatus === 'PENDING' && fresh.storyStatus !== 'PENDING';
      const title = storyFinished && fresh.title && !state.titleEdited ? fresh.title : cur.title;
      const cover = fresh.coverImage
        ? {
            coverImage: fresh.coverImage,
            coverImageCredit: fresh.coverImageCredit,
            coverImageLicense: fresh.coverImageLicense,
            coverImageSourceUrl: fresh.coverImageSourceUrl,
          }
        : {};
      return {
        currentItinerary: {
          ...cur,
          title,
          ...cover,
          steps,
          enrichingPlaceIds: fresh.enrichingPlaceIds ?? [],
          storyStatus: fresh.storyStatus,
        },
        itineraries: title === cur.title
          ? state.itineraries
          : state.itineraries.map((it) => (it.id === cur.id ? { ...it, title } : it)),
      };
    }),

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
    if (state.isSelectingAlternative) return;
    set({ isSelectingAlternative: true, alternativeError: null });
    try {
      const updated = await selectAlternative(itineraryId, stepId, alternativeId);
      set(() => ({ currentItinerary: updated, expandedStepId: null }));
    } catch (e) {
      set({ alternativeError: await refreshIfStale(e, itineraryId, '대안 선택에 실패했습니다.') });
    } finally {
      set({ isSelectingAlternative: false });
    }
  },

  reorderStepsAction: async (itineraryId, dayNumber, orderedStepIds) => {
    const state = useItineraryStore.getState();
    if (state.isEditingSteps || !state.currentItinerary) return;
    const snapshot = state.currentItinerary;
    // 교통정보는 서버 응답이 채운다.
    set({
      isEditingSteps: true,
      stepError: null,
      currentItinerary: reorderStepsLocally(snapshot, dayNumber, orderedStepIds),
    });
    try {
      const updated = await reorderSteps(itineraryId, dayNumber, orderedStepIds);
      set(() => ({ currentItinerary: updated }));
    } catch (e) {
      set({ currentItinerary: snapshot });
      set({ stepError: await refreshIfStale(e, itineraryId, '순서 변경에 실패했습니다.') });
    } finally {
      set({ isEditingSteps: false });
    }
  },

  deleteStepAction: async (itineraryId, stepId) => {
    const state = useItineraryStore.getState();
    if (state.isEditingSteps || !state.currentItinerary) return;
    set({ isEditingSteps: true, stepError: null });
    try {
      const updated = await deleteStep(itineraryId, stepId);
      set(() => ({ currentItinerary: updated, expandedStepId: null }));
    } catch (e) {
      set({ stepError: await refreshIfStale(e, itineraryId, '일정 삭제에 실패했습니다.') });
    } finally {
      set({ isEditingSteps: false });
    }
  },

  addStepAction: async (itineraryId, dayNumber, placeId) => {
    const state = useItineraryStore.getState();
    if (state.isEditingSteps || !state.currentItinerary) return false;
    set({ isEditingSteps: true, stepError: null });
    try {
      const updated = await addStep(itineraryId, dayNumber, placeId);
      set(() => ({ currentItinerary: updated }));
      return true;
    } catch (e) {
      set({ stepError: await refreshIfStale(e, itineraryId, '장소를 넣지 못했습니다.') });
      return false;
    } finally {
      set({ isEditingSteps: false });
    }
  },

  moveStepAction: async (itineraryId, stepId, toDay) => {
    const state = useItineraryStore.getState();
    if (state.isEditingSteps || !state.currentItinerary) return;
    set({ isEditingSteps: true, stepError: null });
    try {
      const updated = await moveStep(itineraryId, stepId, toDay);
      set(() => ({ currentItinerary: updated, expandedStepId: null }));
    } catch (e) {
      set({ stepError: await refreshIfStale(e, itineraryId, '다른 날로 옮기지 못했습니다.') });
    } finally {
      set({ isEditingSteps: false });
    }
  },

  clearStepError: () => set({ stepError: null }),

  setLoading: (loading) => set({ isLoading: loading }),

  clearAlternativeError: () => set({ alternativeError: null }),

  reportAlternativeError: async (e, itineraryId) => {
    set({ alternativeError: await refreshIfStale(e, itineraryId, '대안 정보를 불러오지 못했습니다.') });
  },

  setLoadingProgress: (progress) => set({ loadingProgress: Math.max(0, Math.min(100, progress)) }),

  setStoryPending: (pending) => set({ storyPending: pending }),

  loadItineraries: (size?: number) => {
    // Sidebar·MainPage·HeaderSearch가 거의 동시에 부르면 같은 요청을 같이 기다린다.
    // 따로 보내면 작은 size 응답이 큰 size 응답을 덮어쓸 수 있다.
    if (listRequest) return listRequest;
    const hadList = useItineraryStore.getState().listStatus === 'success';
    set({ isLoading: true, ...(hadList ? {} : { listStatus: 'loading' as const }) });
    // 실패는 listStatus로 알린다. 거부된 promise를 돌려주면 결과를 안 보는 호출부마다 처리되지 않은 거부가 남는다.
    listRequest = fetchMyItineraries(0, size ?? 20)
      .then((page) => set({ itineraries: page.content, listStatus: 'success' }))
      .catch(() => {
        if (!hadList) set({ listStatus: 'error' });
      })
      .finally(() => {
        set({ isLoading: false });
        listRequest = null;
      });
    return listRequest;
  },

  removeItinerary: async (id) => {
    if (useItineraryStore.getState().isDeleting) return;
    set({ isDeleting: true });
    try {
      await deleteItinerary(id);
      // 재조회 실패와 무관하게 로컬 목록에서 바로 뺀다.
      set((state) => ({ itineraries: state.itineraries.filter((it) => it.id !== id) }));
      // 재조회가 실패해도 삭제 성공을 되돌리지 않는다.
      try {
        const page = await fetchMyItineraries();
        set({ itineraries: page.content });
      } catch {
        /* 목록 정합성은 다음 로드에서 회복 */
      }
    } finally {
      set({ isDeleting: false });
    }
  },

  patchItinerarySummary: (id, patch) =>
    set((state) => ({
      itineraries: state.itineraries.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    })),
}));
