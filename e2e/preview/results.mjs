// 로컬 미리보기 전용. 브라우저별로 공개 코스 사본만 수정하고 파일에는 기록하지 않는다.
import { randomUUID } from 'node:crypto';
import { samples } from './sample.mjs';

const sessions = new Map();
const places = samples.flatMap(s => [...s.itinerary.steps.map(step => step.place), ...s.nearby]);
const copy = s => ({ ...structuredClone(s.itinerary), revision: 0 });

export function previewSession(req, res) {
  const cookie = req.headers.cookie?.match(/(?:^|; *)shgPreview=([\da-f-]+)/)?.[1];
  if (sessions.has(cookie)) return sessions.get(cookie);
  const id = randomUUID();
  const session = { trips: new Map(samples.map(s => [s.summary.id, copy(s)])), links: new Map(), restore: new Map() };
  if (sessions.size >= 30) sessions.delete(sessions.keys().next().value);
  sessions.set(id, session);
  res.setHeader('Set-Cookie', 'shgPreview=' + id + '; HttpOnly; Path=/; SameSite=Strict');
  return session;
}

export function resetPreview(session, sample) {
  session.trips.set(sample.summary.id, copy(sample));
  session.links.delete(sample.summary.id);
  session.restore.delete(sample.summary.id);
  session.review = null;
}

function sharedTrip(path) {
  for (const session of sessions.values()) {
    for (const [id, link] of session.links) {
      if (path !== '/api/shared/' + link.shareToken || Date.parse(link.expiresAt) < Date.now()) continue;
      const trip = session.trips.get(id);
      if (trip) return { ...trip, revision: null, totalBudget: null, costSummary: null, tags: [],
        steps: trip.steps.map(s => ({ ...s, userNotes: null, reservation: null, alternatives: [] })) };
    }
  }
  return null;
}

const unknownLeg = { transportationMode: null, transportationDuration: null,
  transportationDistance: null, transportationCost: null, travelEstimated: false };

// 이동 구간이 바뀌면 이전 장소의 이동 정보를 재사용하지 않는다. 실제 경로 조회는 하지 않는다.
function arrange(trip, days) {
  const steps = [];
  for (const [dayNumber, visits] of days) {
    const slots = trip.steps.filter(s => s.dayNumber === dayNumber);
    visits.forEach((s, i) => {
      const time = slots[i] ?? {};
      const sameLeg = slots[i]?.id === s.id && slots[i - 1]?.id === visits[i - 1]?.id;
      steps.push({ ...s, dayNumber, stepOrder: steps.length + 1,
        startTime: time.startTime ?? null, endTime: time.endTime ?? null,
        ...(!sameLeg && unknownLeg) });
    });
  }
  trip.steps = steps;
  trip.costSummary = null;
}

function updateSteps(trip, method, action, body) {
  const days = new Map([1, 2].map(day => [day, trip.steps.filter(s => s.dayNumber === day)]));
  const visits = days.get(body.dayNumber);
  if (method === 'PATCH' && action === 'steps/reorder' && visits) {
    const ids = body.orderedStepIds;
    if (!Array.isArray(ids) || ids.length !== visits.length || !visits.every(s => ids.includes(s.id))) return false;
    days.set(body.dayNumber, ids.map(id => visits.find(s => s.id === id)));
  } else if (method === 'POST' && action === 'steps' && visits) {
    const place = places.find(p => p.id === body.placeId && p.region === trip.destination);
    if (!place || visits.some(s => s.place.id === place.id)) return false;
    const id = Math.max(...trip.steps.map(s => s.id)) + 1;
    visits.push({ id, place, fixed: false, notes: null, estimatedCost: null, alternatives: [] });
  } else {
    const match = action.match(/^steps\/(\d+)(\/move)?$/);
    const step = match && trip.steps.find(s => s.id === Number(match[1]));
    if (!step || days.get(step.dayNumber).length === 1) return false;
    if (method === 'PATCH' && match[2] && !step.fixed && days.has(body.toDay) && step.dayNumber !== body.toDay) {
      days.get(body.toDay).push(step);
    } else if (method !== 'DELETE' || match[2]) return false;
    days.set(step.dayNumber, days.get(step.dayNumber).filter(s => s !== step));
  }
  arrange(trip, days);
  return true;
}

export function resultFixture(session, route, method, query, body, reply) {
  if (method === 'GET' && route.startsWith('/api/shared/')) {
    const trip = sharedTrip(route);
    return reply(trip, trip ? 200 : 404);
  }
  if (method === 'GET' && route === 'itineraries') {
    const content = [...session.trips.values()].map(t => {
      const { id, title, destination, tags, startDate, endDate, status, createdAt, coverImage } = t;
      return { id, title, destination, tags, startDate, endDate, status, createdAt, coverImage };
    });
    return reply({ content, number: 0, size: 20, totalElements: content.length, totalPages: 1 });
  }
  if (method === 'GET' && route === 'places/search') {
    const name = query.get('keyword')?.trim();
    const lat = Number(query.get('lat'));
    const lng = Number(query.get('lng'));
    const radius = Number(query.get('radius') ?? 10);
    const content = places.filter(p => name && p.name.includes(name)
      && Math.hypot(p.latitude - lat, (p.longitude - lng) * Math.cos(lat * Math.PI / 180)) * 111 <= radius);
    return reply({ content: [...new Map(content.map(p => [p.name, p])).values()].slice(0, 10) });
  }
  if (method === 'GET' && route.startsWith('places/')) return reply(places.find(p => route === 'places/' + p.id) ?? null);
  const [, id, action = ''] = route.match(/^itineraries\/(\d+)(?:\/(.+))?$/) ?? [];
  const trip = session.trips.get(Number(id));
  if (!trip) return reply(null, 404);
  if (!action && method === 'GET') return reply(trip);
  if (!action && method === 'DELETE') {
    session.trips.delete(trip.id);
    session.links.delete(trip.id);
    return reply(null);
  }
  if (!action && method === 'PUT') {
    trip.revision++;
    for (const key of ['title', 'tags', 'totalBudget']) if (key in body) trip[key] = body[key];
    return reply(trip);
  }
  if (action === 'finalize' && method === 'POST') {
    trip.revision++;
    trip.status = 'FINALIZED';
    return reply(trip);
  }
  if (action === 'share' && method === 'POST') {
    if (!session.links.has(trip.id)) session.links.set(trip.id, {
      shareToken: 'preview-' + randomUUID(), expiresAt: new Date(Date.now() + 86400000).toISOString(),
    });
    return reply(session.links.get(trip.id));
  }
  if (method !== 'GET' && query.get('expectedVersion') !== String(trip.revision)) return reply(null, 409);
  if (method === 'POST' && action === 'undo') {
    const previous = session.restore.get(trip.id);
    if (!previous || previous.revision + 1 !== trip.revision) return reply(null, 409);
    session.restore.delete(trip.id);
    previous.revision = trip.revision + 1;
    session.trips.set(trip.id, previous);
    return reply(previous);
  }
  const previous = structuredClone(trip);
  const save = () => {
    session.restore.set(trip.id, previous);
    trip.revision++;
    return reply(trip);
  };
  const swap = action.match(/^steps\/(\d+)\/(?:alternatives\/(\d+)\/preview|select-alternative)$/);
  if (swap) {
    const index = trip.steps.findIndex(s => s.id === Number(swap[1]));
    const step = trip.steps[index];
    const alt = step?.alternatives.find(a => a.id === Number(swap[2] ?? body.alternativeId));
    if (!alt) return reply(null, 404);
    if (swap[2] && method === 'GET') return reply({
      incoming: null, outgoing: null, costBefore: step.estimatedCost, costAfter: alt.estimatedCost,
      openAtTime: null, closedThatDay: null, alreadyOnDay: null, resolvedNotices: [], newNotices: [],
      blockedReason: null, nights: 1,
    });
    if (swap[2] || method !== 'PATCH') return reply(null, 400);
    for (const k of ['place', 'estimatedCost']) [step[k], alt[k]] = [alt[k], step[k]];
    Object.assign(step, unknownLeg, { notes: null });
    const next = trip.steps[index + 1];
    if (next?.dayNumber === step.dayNumber) Object.assign(next, unknownLeg);
    trip.costSummary = null;
    return save();
  }
  if (action.startsWith('steps') && updateSteps(trip, method, action, body)) return save();
  return reply(null, 400);
}
