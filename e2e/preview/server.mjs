// Node 24 이상. npm run build 후 npm run preview:trip. 미리보기 전용이며 Next 라우트에 등록하지 않는다.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import next from 'next';
import { ROUTES } from '../../lib/routes.ts';
import { ACTIVE_CHAT_KEY, ACTIVE_JOB_KEY, NEW_TRIP_JOB_KEY, NEW_TRIP_SENTENCE_KEY } from '../../lib/constants/newTrip.ts';
import { previewSession, resetPreview, resultFixture } from './results.mjs';
import { createChat, dashboardTrips, samples } from './sample.mjs';

const hostname = '127.0.0.1';
const port = Number(process.env.PREVIEW_PORT ?? 4191);
const origin = `http://${hostname}:${port}`;
// 공유 페이지의 서버 조회도 아래의 로컬 대역으로만 보낸다. 모든 /api 요청은 Next보다 먼저 처리한다.
process.env.BACKEND_URL = origin;
const app = next({ dev: false, hostname, port });
await app.prepare();
const render = app.getRequestHandler();
const index = readFileSync(new URL('./index.html', import.meta.url));
const chats = new Map();

// 검증용 가정값(ms). 초안과 경로 계산에 시간을 두고, 저장 후에는 실제 서버처럼 연달아 전송한다.
const timeline = [
  [0, 'ENRICHING', 10], [4800, 'SEARCHING', 20], [7700, 'SELECTING', 50],
  [26200, 'OPTIMIZING', 65], [36500, 'VALIDATING', 80], [38500, 'SAVING', 90],
];
const savedAt = 40000;
const answerDelay = { CITY: 2800, DATES: 1800, COMPANY: 1600, MOOD: 2600, TRANSPORT: 1900, ANCHORS: 3100 };

function startPreview(res, scene, theme, { summary, notes }) {
  // 'created'도 같은 완료 이벤트를 거친다. 로컬에서만 대기 구간을 건너뛴다.
  const created = scene === 'created';
  if (created) scene = 'wait';
  const startedAt = Date.now() - (created ? savedAt : 0);
  const destinations = {
    trips: ROUTES.trips, home: '/', chat: ROUTES.newTrip, conversation: ROUTES.newTrip, wait: ROUTES.generating,
    review: `${ROUTES.newTrip}?previewReview=${summary.id}`,
    planning: ROUTES.generating, hold: ROUTES.generating, result: ROUTES.trip(summary.id),
  };
  const job = ['wait', 'planning', 'hold'].includes(scene)
    ? { jobId: 'local-' + scene + '-' + summary.id + '-' + startedAt, chatId: null, notes } : null;
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(`<!doctype html><html lang="ko"><meta charset="utf-8"><title>SHG trip</title>
    <script>
    localStorage.setItem('theme', '${theme}');
    for (const key of ${JSON.stringify([ACTIVE_CHAT_KEY, ACTIVE_JOB_KEY, NEW_TRIP_JOB_KEY, NEW_TRIP_SENTENCE_KEY])}) {
      sessionStorage.removeItem(key);
    }
    const job = ${JSON.stringify(job)};
    if (job) sessionStorage.setItem('${NEW_TRIP_JOB_KEY}', JSON.stringify(job));
    if ('${scene}' === 'conversation') sessionStorage.setItem('${NEW_TRIP_SENTENCE_KEY}', '${summary.destination}');
    location.replace('${destinations[scene]}');
    </script></html>`);
}

function previewChat(sample) {
  const chat = createChat();
  let current = chat();
  for (const [questionId, , , text] of sample?.prompts ?? []) {
    current = chat('answers', { questionId, text });
  }
  if (chats.size >= 30) chats.delete(chats.keys().next().value);
  chats.set(current.id, chat);
  return current;
}

function stream(res, scene, { summary, dayEvents }, startedAt) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
  const emit = (name, data) => res.write(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`);
  const sendDays = () => dayEvents.forEach(day => emit('step-stream', day));
  if (scene === 'planning' || scene === 'hold') {
    emit('progress', { stage: scene === 'planning' ? 'OPTIMIZING' : 'SAVING', percentage: scene === 'planning' ? 65 : 90 });
    if (scene === 'hold') sendDays();
    const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 30000);
    res.on('close', () => clearInterval(heartbeat));
    return;
  }

  let timer;
  function send() {
    // 새로고침해도 처음부터 다시 기다리지 않는다.
    const elapsed = Math.max(0, Date.now() - startedAt);
    if (elapsed >= savedAt) {
      sendDays();
      emit('progress', { stage: 'COMPLETE', percentage: 100 });
      emit('complete', { status: 'DONE', itineraryId: summary.id });
      return res.end();
    }
    const current = timeline.findLastIndex(([at]) => at <= elapsed);
    emit('progress', { stage: timeline[current][1], percentage: timeline[current][2] });
    timer = setTimeout(send, (timeline[current + 1]?.[0] ?? savedAt) - elapsed);
  }
  res.on('close', () => clearTimeout(timer));
  send();
}

async function fixture(req, res, path) {
  const { method } = req;
  function reply(data, status = 200) {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    const error = status === 200 ? null : { message: '로컬 예시에서 처리할 수 없는 요청이에요.' };
    res.end(JSON.stringify({ success: !error, data, error }));
  }
  if (path === '/api/auth/session') return reply({ isAuthenticated: true, user: { id: 1, guest: true, nickname: '여행자' } });
  const route = path.replace(/^\/api\/proxy\//, '');
  const session = path.startsWith('/api/shared/') ? null : previewSession(req, res);
  let raw = '';
  if (['PUT', 'POST', 'PATCH'].includes(method)) {
    req.setEncoding('utf8');
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 8192) return reply(null, 413);
    }
  }
  const body = JSON.parse(raw || '{}');
  if (method === 'GET') {
    if (route === 'itineraries/generation-quota') return reply({ guest: true, used: 0, remaining: 5, limit: 5, blockedUntil: null });
    if (route === 'trip-chats/current') {
      // 테마별 미리보기 탭이 같은 쿠키를 쓰므로 요청이 시작된 화면에서 예시를 고른다.
      const ref = new URL(req.headers.referer ?? '/', origin);
      const id = ref.origin === origin && ref.pathname === ROUTES.newTrip && ref.searchParams.get('previewReview');
      const sample = samples.find(s => String(s.summary.id) === id);
      return reply(sample ? previewChat(sample) : chats.get(session.review)?.() ?? null);
    }
    const job = route.match(/^itineraries\/generate\/local-(wait|planning|hold|flow)-(\d+)-(\d{13})\/(stream|result)$/);
    if (job) {
      const sample = samples.find(s => s.summary.id === Number(job[2]));
      if (!sample) return reply(null, 404);
      const startedAt = Number(job[3]);
      if (job[4] === 'stream') return stream(res, job[1], sample, startedAt);
      if (job[1] === 'hold' || job[1] === 'planning' || Date.now() - startedAt < savedAt) return reply(null, 404);
      await delay(260);
      return reply(sample.summary.id);
    }
  }
  if (method === 'POST' && route.startsWith('trip-chats/from-itinerary/')) {
    const sample = samples.find(s => route === 'trip-chats/from-itinerary/' + s.summary.id);
    if (!sample || !session.trips.has(sample.summary.id)) return reply(null, 404);
    const review = previewChat(sample);
    session.review = review.id;
    return reply(review);
  }
  if (method === 'POST' && route === 'trip-chats') {
    return reply(previewChat());
  }
  const chatRoute = route.match(/^trip-chats\/([^/]+)(?:\/(answers|edits|edits\/cancel|confirm))?$/);
  if (chatRoute && method === 'DELETE') {
    chats.delete(chatRoute[1]);
    return reply(null);
  }
  if (chatRoute && method === 'POST' && chats.has(chatRoute[1])) {
    const chat = chats.get(chatRoute[1]);
    if (chatRoute[2] === 'answers') await delay(answerDelay[body.questionId] ?? 2000);
    if (chatRoute[2] === 'confirm') await delay(450);
    const response = chat(chatRoute[2], body);
    if (chatRoute[2] === 'confirm') {
      const sample = samples.find(s => response.jobId?.startsWith('local-flow-' + s.summary.id + '-'));
      if (sample) resetPreview(session, sample);
    }
    return reply(response);
  }
  return resultFixture(session, route, method, new URL(req.url, origin).searchParams, body, reply);
}

createServer(async (req, res) => {
  try {
    if (req.headers.host !== `${hostname}:${port}` || (req.headers.origin && req.headers.origin !== origin)) {
      res.writeHead(403).end();
      return;
    }
    const { pathname, searchParams } = new URL(req.url, origin);
    if (pathname === '/preview' || pathname === '/preview/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(index);
      return;
    }
    const entry = pathname.match(/^\/preview\/(trips|home|chat|conversation|review|wait|planning|hold|created|result)\/(light|dark)$/);
    if (entry) {
      const sample = samples.find(s => s.summary.destination === searchParams.get('city')) ?? samples[0];
      const session = previewSession(req, res);
      if (entry[1] === 'trips') {
        const trips = dashboardTrips();
        for (const trip of trips) session.trips.set(trip.id, trip);
        const selected = trips.find(trip => trip.destination === searchParams.get('city'));
        if (selected) return startPreview(res, 'result', entry[2], { summary: selected });
      } else resetPreview(session, sample);
      if (entry[1] === 'result' && searchParams.has('notes') && sample.summary.destination === '강릉') {
        session.trips.get(sample.summary.id).qualityNotices = [
          "1일차 '경포호 자전거 타기'를 일정에 넣지 못했어요.",
          "여행 전체 · '야경 보기'을(를) 일정에 넣지 못했어요.",
        ];
      }
      return startPreview(res, entry[1], entry[2], sample);
    }
    if (pathname.startsWith('/api/')) return await fixture(req, res, pathname);
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
    delete req.headers.cookie;
    await render(req, res);
  } catch {
    if (!res.headersSent) res.writeHead(400);
    res.end();
  }
}).listen(port, hostname, () => console.log(`SHG trip  ${origin}/preview`));
