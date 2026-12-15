# E2E (Playwright)

사용자 관점 브라우저 검증. OAuth 로그인은 자동화가 불가하므로, 로컬 시크릿으로 `__session`
쿠키를 위조해(→ `e2e/fixtures/session.ts`) 실제 로그인 유저처럼 동작한다.

## 로컬에서 여행 화면 보기

Node 24 이상에서 `npm run build` 후 `npm run preview:trip`을 실행하고 [화면 모음](http://127.0.0.1:4191/preview)을 연다.
실제 배포용 화면을 사용하며 이 포트에서만 대화 응답과 SSE를 로컬 예시로 제공한다. 강릉·경주·부산·교토 중 선택하거나 첫 답변에 입력한 도시의 1박 2일 예시를 보여 준다. 다른 지역은 여행 메모까지만 볼 수 있다. 직접 입력한 내용은 메모까지만 반영된다. 메모에서 바로 시작하려면 [부산 라이트](http://127.0.0.1:4191/preview/review/light?city=부산) 또는 [부산 다크](http://127.0.0.1:4191/preview/review/dark?city=부산)를 연다.
시연용으로 답변마다 1.6~3.1초, 일정 생성에 약 40초를 둔다. 실측값은 아니다. 초안과 이동 시간 계산에 길게 머물고, 저장 뒤에는 날짜별 장소와 완료 이벤트가 연달아 온다. [부산 대기부터 결과까지](http://127.0.0.1:4191/preview/wait/light?city=부산)와 [교토 대기부터 결과까지](http://127.0.0.1:4191/preview/wait/dark?city=교토)에서 확인할 수 있다.

[부산 풍경](http://127.0.0.1:4191/preview/planning/light?city=부산)과 [교토 풍경](http://127.0.0.1:4191/preview/planning/dark?city=교토)은 결과로 넘어가지 않는다. 여행을 새로 만들 때마다 캐릭터가 탈것을 하나 골라 탄다. 위 두 링크는 60%에서 풍경만 계속 움직인다. 진행률 전환은 40초 예시에서 확인한다. 시스템에서 동작 줄이기를 켜면 구름·도로 표지판·역명판·부표의 숫자만 바뀐다. 그림 속 탈것은 실제 여행 메모와 무관하다.
[강릉 일정](http://127.0.0.1:4191/preview/result/light?city=강릉)에서 1일차 점심의 ‘대안 2개’를 열어 장소를 바꿀 수 있다. [부산 일정](http://127.0.0.1:4191/preview/result/dark?city=부산)에서 가까운 핀을 하나씩 눌러 본다. 사진이 없는 장소에는 분류 그림이 나온다.

데이터베이스나 백엔드는 필요하지 않다. 지도와 사진은 기존 공개 주소에서 읽어 온다. 편집·확정·삭제와 공유 링크는 로컬 서버 메모리 안에서만 동작한다. 브라우저별로 분리하고 예시 진입 링크를 다시 열면 해당 도시의 변경과 링크를 초기화한다. 검색은 공개 코스 속 장소만 지원한다. 순서나 날짜를 바꾸면 예시 시간대를 재사용하고 새 이동 구간과 비용은 계산하지 않는다.

## Playwright 전제 조건
- 백엔드 실행 중: `cd shg-trip-back && docker compose up -d && ./gradlew bootRun` (:8080)
- 프론트 실행 중: `npm run dev` (:3000)
- 시크릿 존재:
  - `shg-trip-front/.env.local` → `SESSION_SECRET` (64 hex)
  - `shg-trip-back/.env` → `JWT_SECRET`
  - (또는 동일 이름 환경변수로 주입. 경로 재지정: `BACK_ENV_PATH`)
- 대상 유저: `E2E_USER_ID` (기본 1). 해당 유저가 DB에 존재해야 함.

## 실행
```bash
npm run e2e         # 기본 — 생성/변형 없는 안전 검증 (실데이터 무변경, 생성 쿼터 소모 X, Haiku 호출 X)
npm run e2e:haiku   # 대화 입력 실연동 (@haiku, Haiku 호출 비용 발생)
npm run e2e:full    # 생성 포함 전체 플로우 (스로어웨이 자동 생성 → 검증 → 자동 삭제)
npm run e2e:gen     # @generation 플로우만
npm run e2e:report  # 마지막 HTML 리포트 열기
npx playwright test --ui   # 인터랙티브 UI 모드
```

## 구성
| 파일 | 내용 | 변형 |
|---|---|---|
| `tests/public.spec.ts` | 랜딩·로그인·보호라우팅 가드 | 없음 |
| `tests/dashboard.spec.ts` | 대시보드·테마·목록 검색·아바타 | 없음 |
| `tests/itinerary-detail.spec.ts` | 상세 렌더·Day탭·대안 펼침·카드 메뉴 | 없음(읽기 전용) |
| `tests/trip-chat.spec.ts` | 대화 입력 화면(대화 API 대역). 데스크톱 + 모바일(Pixel 7) | 없음 |
| `tests/quality-status.spec.ts` | 저장 관문 판정 안내·추정 이동 표시·미차감 생성 한도(일정·대화·생성 API 대역) | 없음 |
| `tests/shared-view.spec.ts` | 공유 화면의 작업 영역·모바일 전환(8080에 대역 서버. 백엔드가 떠 있으면 건너뛰므로 백엔드를 끄고 `npx playwright test shared-view`) | 없음 |
| `tests/intercity-leg.spec.ts` | 도시를 옮기는 날의 첫 구간 표시(차·열차, 일정 API 대역) | 없음 |
| `tests/trip-chat-haiku.spec.ts` `@haiku` | 대화 입력 실연동(실제 Haiku). `npm run e2e:haiku`, 대화 기록은 `TRIP_CHAT_TRANSCRIPT_DIR` | 대화 세션만, 끝나면 보관 |
| `tests/full-flow.spec.ts` `@generation` | 대화 입력→생성→대안선택→편집→공유→확정→스톱삭제 | 스로어웨이만, 자동 삭제 |

## 주의
- `full-flow`는 실제 Claude 호출로 일정을 생성한다(비용 + 30일 쿼터 5회 소모). 기본 `e2e`에서는
  `--grep-invert @generation`으로 제외된다.
- 시크릿은 런타임에 파일/환경변수에서 읽으며 저장소에 커밋되지 않는다.

### 일정 메모와 편집 복구

로컬 예시에서 [강릉 일정 메모](http://127.0.0.1:4191/preview/result/light?city=강릉&notes=1)를 열고 하루 합계 옆의 ‘참고 2개’를 누르면 일차별 메모와 여행 전체 메모가 펼쳐진다. 이 주소는 해당 브라우저의 강릉 예시만 초기화한다. 일반 결과 링크에는 메모를 넣지 않는다. 다른 로컬 예시가 실행 중이면 양쪽 명령에서 같은 대체 포트를 사용한다.

```sh
PREVIEW_PORT=4193 npm run preview:trip
E2E_BASE_URL=http://127.0.0.1:4193 npx playwright test e2e/tests/course-consistency.spec.ts e2e/tests/preview-result.spec.ts --workers=1
```

공개 코스 검사는 모든 원본과 같은 경로의 검수본을 대조한다. 예시 서버에는 실제 경로 계산과 버전 관리 기능이 없다. 저장 후의 배치와 경고 판정은 격리된 백엔드에서 별도로 검증한다.
