# Known Issues

## Task 3 검증 후 발견된 이슈

### [Info] app/layout.tsx가 'use client'
- 파일: `app/app/layout.tsx`
- 현재 경로에 따라 레이아웃을 구분하는 useSelectedLayoutSegments 사용
- 로그인 영역에 별도 metadata 필요 시 layout 분리 검토
