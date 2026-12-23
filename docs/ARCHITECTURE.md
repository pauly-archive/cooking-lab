# 아키텍처

Cooking Lab 은 서버 없이 브라우저에서 동작하는 정적 단일 페이지 앱입니다. 로그인했을 때만 공통 백엔드 pauly-api 와 기록을 맞춥니다.

## 전체 구성

```mermaid
flowchart LR
  U[브라우저] -->|화면과 자료 파일| P[GitHub Pages cooking-lab]
  U -->|기록 저장| L[(LocalStorage)]
  U -->|로그인한 경우만| A[pauly-api]
  A --> D[(Cloudflare D1)]
  U -->|ID 토큰| G[Google Identity Services]
  U -->|사진| C[위키미디어 공용]
```

- 화면과 공개 레시피와 요리 사전 자료는 모두 GitHub Pages 의 정적 파일입니다
- 사진은 저장소에 복제하지 않고 위키미디어 공용 주소에서 바로 불러옵니다
- pauly-api 가 멈춰도 화면과 브라우저 기록은 그대로 동작합니다

## 기술

| 구분 | 기술 |
| --- | --- |
| 화면 | React 19 와 React Router 7 |
| 언어 | TypeScript |
| 빌드 | Vite 8 |
| 스타일 | Tailwind CSS 4 와 CSS 변수 |
| 테스트 | Vitest 와 jsdom |
| 린트 | oxlint. 경고도 실패로 봅니다 |

## 코드 구조

| 파일 | 맡는 일 |
| --- | --- |
| `src/main.tsx` | 앱 시작과 라우터 연결 |
| `src/App.tsx` | 경로와 레시피 목록과 상세와 입력과 요리 기록과 계량과 안내 화면 |
| `src/ShoppingPage.tsx` | 장보기 화면 |
| `src/shopping.ts` | 장보기 항목 만들기와 중복 막기와 묶기와 복사 글 |
| `src/DishesPage.tsx` | 요리 사전 화면과 나라 지역 묶음 |
| `src/recipes.ts` | 레시피 자료 모양과 재료 읽기와 인분 계산과 단위 표시와 검색 |
| `src/publicRecipes.ts` | 공개 레시피 세 가지 자료를 합치고 번역을 붙이는 묶음 |
| `src/publicSources.ts` | 공개 레시피 출처 이름과 ID 규칙 |
| `src/wikitext.ts` | 위키북스 위키 문법 해석 |
| `src/store.ts` | 브라우저 저장과 계정별 공간과 내보내기와 불러오기 |
| `src/sync.ts` | Google 로그인과 pauly-api 동기화와 탈퇴 |
| `src/LoginPage.tsx` | 로그인 화면 |
| `src/policy.ts` | 이메일 가입 입력 규칙 |
| `src/Layout.tsx` | 머리글과 메뉴와 바닥글과 테마 |
| `src/ui.tsx` | 공통 화면 부품 |
| `src/data` | 공개 레시피 원자료와 한국어 번역 |
| `public/data/dishes.json` | 요리 사전 자료 |
| `scripts` | 자료 수집 스크립트와 커밋 메시지 검사 |

## 화면 불러오기

1. 첫 화면 파일에는 앱 코드와 공개 레시피 출처 정보만 들어 있습니다
2. 공개 레시피 본문은 `src/publicRecipes.ts` 묶음으로 나누어 따로 내려받습니다. 받는 동안에는 불러오는 중이라고 보여 주고 실패하면 안내만 띄웁니다
3. 요리 사전 자료는 요리 사전 화면을 열 때 `public/data/dishes.json` 을 받습니다
4. 내 레시피와 요리 기록과 장보기는 어느 자료를 못 받아도 그대로 쓸 수 있습니다

## 브라우저 저장 구조

모든 키는 `cooking-lab:` 으로 시작합니다.

| 키 | 내용 | 서버에 올림 |
| --- | --- | --- |
| `recipes` | 내 레시피 목록 | 예 |
| `logs` | 요리 기록 목록 | 예 |
| `fav-public` | 즐겨찾기한 공개 레시피 ID | 예 |
| `shopping` | 장보기 목록 | 예 |
| `theme` | 테마 | 아니요 |
| `cloud` | 동기화 연결 상태와 마지막 버전 | 아니요 |
| `conflict-backup` | 충돌 해결 때 남긴 반대쪽 기록 | 아니요 |
| `active-owner` | 지금 로그인한 계정의 내부 ID | 아니요 |

- 로그인하지 않으면 `cooking-lab:` 바로 아래 키를 씁니다
- 로그인하면 `cooking-lab:account:<내부 ID>:` 아래 키를 씁니다. 계정마다 공간이 나뉘고 비로그인 기록은 사용자가 가져오기를 누를 때만 복사합니다
- `useStored` 훅이 키마다 형식 검사 함수를 받습니다. 형식이 맞지 않는 값은 쓰지 않고 기본값을 보여 줍니다
- 내보내기 파일은 `{ app, exportedAt, data }` 모양이고 다른 앱의 파일은 불러오지 않습니다

## 경로와 배포 주소

- Vite 의 base 와 라우터 기준 경로는 `/cooking-lab/` 입니다
- GitHub Pages 는 단일 페이지 앱 경로를 모르므로 빌드할 때 `index.html` 을 `404.html` 로 복사합니다. 깊은 주소로 바로 들어오면 HTTP 상태는 404 이지만 화면은 정상으로 열립니다

## 설계 결정

| 결정 | 이유 |
| --- | --- |
| 기록을 먼저 브라우저에 저장 | 로그인하지 않아도 쓰고 서버가 멈춰도 기록을 잃지 않습니다 |
| 공개 레시피를 따로 내려받기 | 첫 화면 파일 크기를 줄이고 자료 실패가 앱 전체로 번지지 않게 합니다 |
| 장보기 양을 글 그대로 저장 | 컵과 그램처럼 단위가 다른 재료를 잘못 더하지 않습니다 |
| 조리 중 체크를 저장하지 않음 | 한 번 요리할 때만 필요한 상태라 기록과 동기화를 가볍게 둡니다 |
| 사진을 복제하지 않음 | 파일마다 이용 조건이 다르므로 원본 주소와 저작자 표시를 그대로 씁니다 |
