# SHG trip

여행 날짜와 가고 싶은 곳을 대화로 정하면 하루 일정이 시간표와 지도에 표시됩니다. 시간표에서 장소를 다른 날로 옮기면 지도에 그려진 동선도 바뀝니다.

[myshgtrip.com](https://myshgtrip.com) · [경주 2박 3일 코스](https://myshgtrip.com/trips/gyeongju/2nights-3days-photo) · [백엔드](https://github.com/byunggwan-kim0918/shg-trip-back)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/result-dark.png">
  <img src="docs/images/result-light.png" alt="경주 1박 2일 일정의 1일차 시간표와 이동 경로 지도">
</picture>

## 경주에서 저녁을 먹고 동궁과 월지까지

[경주 야경 코스 첫날](content/trips/gyeongju/2nights-3days-photo.json#L70)에는 황남경주식당에서 저녁을 먹고 18시 40분에 출발합니다. 차로 3분을 이동해 18시 43분부터 20시 13분까지 동궁과 월지에 머무는 일정입니다.

비슷한 여행을 계획한다면 [새 여행](https://myshgtrip.com/app/trips/new)에 이렇게 적어 보세요.

> 경주에 2박 3일로 가요. 첫날 저녁 먹고 동궁과 월지에서 야경을 보고 싶어요.

로그인 없이 시작할 수 있습니다. 대화에서 날짜와 이동 수단을 확인한 뒤 `일정 만들기`를 누르세요. [공개 코스](https://myshgtrip.com/trips)에서 여행 조건을 가져와도 됩니다.

## 일정 생성 중에 새로고침하면

브라우저와 연결이 끊겨도 서버는 일정을 계속 만듭니다. 이때 새로 생성을 요청하면 같은 여행에 생성 횟수를 두 번 쓸 수 있습니다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/generation-recovery-dark.png">
  <img src="docs/images/generation-recovery.png" alt="새로고침 후 기존 jobId로 결과를 조회합니다. 일정 ID가 있으면 상세 화면을 열고, 404가 오면 같은 작업의 SSE에 다시 연결합니다.">
</picture>

생성 화면은 `jobId`를 `sessionStorage`에 보관합니다. [새로고침할 때](components/itinerary/LoadingScreen.tsx#L105)는 이 ID로 결과를 먼저 조회합니다. 서버가 일정 ID를 돌려주면 해당 일정을 열고, 아직 결과가 없으면 같은 작업의 서버 전송 이벤트(SSE)를 다시 구독합니다.

화면을 열어 둔 상태에서 연결이 끊어지면 [1.5초, 3초, 4.5초 간격으로 재연결을 시도합니다](components/itinerary/LoadingScreen.tsx#L260). 세 번 모두 실패하면 `내 여행`에서 저장 여부를 확인하도록 안내합니다.

## 요청 경로

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/system-architecture-dark.png">
  <img src="docs/images/system-architecture.png" alt="API 요청은 공개 ALB, Next.js BFF, 내부 ALB를 거쳐 Spring Boot에 도착합니다. 정적 파일은 CloudFront가 S3에서 가져옵니다.">
</picture>

Next.js는 `/api/proxy`에서 HttpOnly 쿠키의 세션을 읽고 인증 정보를 붙여 [내부 ALB](https://github.com/byunggwan-kim0918/shg-trip-back/blob/main/terraform/ecs.tf#L251)로 요청을 보냅니다. SSE도 같은 경로를 거칩니다.

배포 전에 열어 둔 탭은 나중에 다른 화면으로 이동할 때 이전 버전의 JS를 요청할 수 있습니다. 그래서 [새 빌드를 배포할 때도 S3에 이전 파일을 남깁니다](https://github.com/byunggwan-kim0918/shg-trip-back/blob/main/terraform/web-assets.tf).

## 로컬에서 실행

### 예시 일정으로 실행

Node.js 24 이상이 필요합니다. 미리보기 서버가 API 응답을 대신하므로 백엔드나 모델 키 없이 일정 편집까지 해볼 수 있습니다.

```sh
git clone https://github.com/byunggwan-kim0918/shg-trip-front.git
cd shg-trip-front
npm ci
npm run build
npm run preview:trip
```

[로컬 미리보기](http://127.0.0.1:4191/preview)에서 `경주`를 선택하고 **저장된 일정과 지도**를 열어 보세요. 예시를 다시 열면 수정 사항이 초기화됩니다.

### 실제 API에 연결

[백엔드](https://github.com/byunggwan-kim0918/shg-trip-back)를 `http://localhost:8080`에서 실행하고, 프런트엔드 루트의 `.env.local`을 설정합니다.

```dotenv
BACKEND_URL=http://localhost:8080
NEXT_PUBLIC_APP_URL=http://localhost:3000
SESSION_SECRET=<64자리 hex 문자열>
```

`SESSION_SECRET`은 `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`로 생성할 수 있습니다. 소셜 로그인도 확인하려면 사용할 제공자의 `NEXT_PUBLIC_<PROVIDER>_CLIENT_ID`를 추가하고 백엔드에도 같은 OAuth 앱의 값을 설정합니다.

```sh
npm ci
npm run dev
```

[로컬 여행 시작 화면](http://localhost:3000/app/trips/new)에서 첫 질문을 확인할 수 있습니다. [로컬 추천 코스](http://localhost:3000/trips)는 저장소의 공개 코스 데이터를 사용합니다.

## 개발 환경과 검사

Next.js 16 App Router와 React 19, TypeScript를 사용합니다. 지도는 MapLibre GL과 OpenFreeMap으로 표시합니다.

```sh
npx tsc --noEmit
npm run lint
npm run build
```

[UI 디자인 가이드](docs/design-dna.md) · [백엔드 저장소](https://github.com/byunggwan-kim0918/shg-trip-back)

## 라이선스

All rights reserved. [LICENSE.md](LICENSE.md)
