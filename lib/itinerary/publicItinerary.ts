import type { Itinerary } from '@/lib/types/itinerary';

/** 공유 페이지의 메타데이터와 클라이언트 모두 공개용 필드만 사용한다. */
export function publicItinerary(trip: Itinerary): Itinerary {
  return {
    id: trip.id, title: trip.title, status: trip.status, destination: trip.destination,
    startDate: trip.startDate, endDate: trip.endDate, coverImage: trip.coverImage,
    coverImageCredit: trip.coverImageCredit, coverImageLicense: trip.coverImageLicense,
    coverImageSourceUrl: trip.coverImageSourceUrl,
    totalBudget: null, tags: [], estimatedCost: trip.estimatedCost,
    costSummary: trip.costSummary ? { ...trip.costSummary, overBudget: null } : null,
    steps: trip.steps.map(s => ({
      id: s.id, dayNumber: s.dayNumber, stepOrder: s.stepOrder, place: s.place,
      startTime: s.startTime, endTime: s.endTime, fixed: s.fixed, mealBreaks: s.mealBreaks,
      transportationMode: s.transportationMode, transportationDuration: s.transportationDuration,
      transportationDistance: s.transportationDistance, transportationCost: s.transportationCost,
      transportationRoute: s.transportationRoute, travelEstimated: s.travelEstimated,
      estimatedCost: s.estimatedCost, costBasis: s.costBasis, notes: s.notes, placeNote: s.placeNote,
      userNotes: null, alternatives: [],
    })),
  };
}
