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
| `src/FridgePage.tsx` | 냉장고 재료로 찾기 화면 |
| `src/fridge.ts` | 재료 이름 정리와 기본 양념 목록과 가진 재료 비율로 레시피 고르기 |
| `src/ShoppingPage.tsx` | 장보기 화면 |
| `src/shopping.ts` | 장보기 항목 만들기와 중복 막기와 레시피별 묶기와 같은 재료 합쳐 보기와 공유 글(`shareText`) |
| `src/DishesPage.tsx` | 요리 사전 화면과 나라 지역 묶음 |
| `src/recipes.ts` | 레시피 자료 모양과 재료 읽기와 인분 계산과 단위 표시와 검색 |
| `src/publicRecipes.ts` | 공개 레시피 세 가지 자료를 합치고 번역을 붙이는 묶음 |
| `src/publicSources.ts` | 공개 레시피 출처 이름과 ID 규칙 |
| `src/wikitext.ts` | 위키북스 위키 문법 해석 |
| `src/store.ts` | 브라우저 저장과 계정별 공간과 불러온 기록 합치기 |
| `src/common.ts` | pauly-archive 앱 공통 백업 형식과 저장 공간 계산과 최근 문제 기록 |
| `src/backup.ts` | 기록 내보내기와 불러오기와 충돌 사본 |
| `src/BackupButtons.tsx` | 기록 내보내기, 불러오기, 충돌 사본 내려받기 버튼 |
| `src/sync.ts` | Google 로그인과 pauly-api 동기화와 탈퇴 |
| `src/LoginPage.tsx` | 로그인 화면 |
| `src/StatusPage.tsx` | 저장 상태 화면 |
| `src/statusLog.ts` | 최근 문제 기록 |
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
| `conflict-backup` | 충돌을 풀거나 파일을 불러오기 전에 남긴 사본. 공통 백업 형식이고 하나만 둡니다 | 아니요 |
| `active-owner` | 지금 로그인한 계정의 내부 ID | 아니요 |
| `status-log` | 최근 문제 20개. 계정 공간 밖에 하나만 둡니다 | 아니요 |

- 로그인하지 않으면 `cooking-lab:` 바로 아래 키를 씁니다
- `theme` 과 `cloud` 와 `conflict-backup` 과 `active-owner` 와 `status-log` 는 기록이 아니라서 내보내기와 동기화와 비로그인 기록 가져오기에 넣지 않습니다
- 같은 주소의 앱들은 브라우저 저장 공간을 함께 씁니다. MDN 의 Storage quotas and eviction criteria 문서(https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria#web_storage)에 "Browsers can store up to 5 MiB of local storage, and 5 MiB of session storage per origin." 라고 적혀 있습니다(2026-12-25 확인). 저장 상태 화면의 약 5 MiB 는 이 문장을 따른 어림값입니다
- 로그인하면 `cooking-lab:account:<내부 ID>:` 아래 키를 씁니다. 계정마다 공간이 나뉘고 비로그인 기록은 사용자가 가져오기를 누를 때만 복사합니다
- `useStored` 훅이 키마다 형식 검사 함수를 받습니다. 형식이 맞지 않는 값은 쓰지 않고 기본값을 보여 줍니다
- 내보내기 파일과 충돌 사본은 pauly-archive 공통 백업 형식 `{ format: "pauly-archive-backup", version: 1, app: "cooking-lab", kind: "export" | "conflict-backup", exportedAt, data }` 입니다. 형식은 `src/common.ts` 에 있고 다른 앱과 같습니다
- `data` 는 동기화가 서버에 올리는 것과 같은 기록이고 키는 `cooking-lab:` 과 계정 접두사를 뺀 이름입니다. 지금 보고 있는 저장 공간만 담습니다
- 파일 이름은 `cooking-lab-backup-YYYY-MM-DD.json` 과 `cooking-lab-conflict-backup-YYYY-MM-DD.json` 입니다. 충돌 사본 파일의 날짜는 사본을 남긴 날입니다
- 불러오기는 공통 형식과 예전 형식 `{ app, exportedAt, data }` 를 읽고 다른 앱 파일과 다른 버전과 깨진 JSON 은 이유를 보여 주며 거절합니다. 값은 키마다 기존 검사 함수(`isRecipe`, `isLog`, `isShoppingItem`, 글자 목록)로 항목마다 확인하고 맞지 않는 항목과 이 앱이 쓰지 않는 키는 버린 뒤 그 수를 알려 줍니다
- 확인 창을 거친 뒤 지금 기록을 `conflict-backup` 에 남기고 파일 기록을 키 단위로 합칩니다. 같은 키는 파일이 이기고 나머지 키는 그대로 둡니다. 로그인 중이면 평소 자동 동기화가 올립니다

## 경로와 배포 주소

- Vite 의 base 와 라우터 기준 경로는 `/cooking-lab/` 입니다
- GitHub Pages 는 단일 페이지 앱 경로를 모르므로 빌드할 때 `index.html` 을 `404.html` 로 복사합니다. 목록에 없는 주소로 바로 들어오면 HTTP 상태는 404 이지만 화면은 정상으로 열립니다
- 빌드할 때 `src/staticPages.ts` 가 고른 주소마다 `index.html` 과 같은 내용의 html 도 만듭니다. 화면 주소 열 개와 공개 레시피마다 있는 `/r/<ID>` 주소는 바로 들어와도 HTTP 상태가 200 입니다. 예를 들어 `/cooking-lab/dishes` 는 `dishes.html` 이 받습니다
- 내 레시피와 고치기 화면 주소는 브라우저에만 있는 자료라 미리 만들 수 없어 지금도 404 상태로 열립니다
- `src/staticPages.test.ts` 가 `App.tsx` 의 경로를 빠짐없이 다루는지 확인합니다
- 빌드할 때 `dist/routes.json` 도 만듭니다. 모양은 `{ "app": "cooking-lab", "routes": ["", "about", "dishes", ...] }` 이고 실제 서버에서 200 이어야 하는 첫 화면 `""` 과 위의 주소별 html 주소를 모두 담습니다. 생성 시각처럼 빌드마다 바뀌는 값은 넣지 않습니다
- pauly-api 의 주간 링크 점검이 https://pauly-archive.github.io/cooking-lab/routes.json 을 읽어 씁니다. GitHub Pages 는 `/cooking-lab/dishes` 에는 `dishes.html` 을 200 으로 주지만 `/cooking-lab/dishes/` 는 404 라서(2026-12-25 확인) 경로 끝에 빗금을 붙이지 않습니다

## 설계 결정

| 결정 | 이유 |
| --- | --- |
| 기록을 먼저 브라우저에 저장 | 로그인하지 않아도 쓰고 서버가 멈춰도 기록을 잃지 않습니다 |
| 공개 레시피를 따로 내려받기 | 첫 화면 파일 크기를 줄이고 자료 실패가 앱 전체로 번지지 않게 합니다 |
| 장보기 양을 글 그대로 저장 | 컵과 그램처럼 단위가 다른 재료를 잘못 더하지 않습니다 |
| 같은 재료 합치기는 화면에서만 계산 | 저장 형식과 동기화 형식을 바꾸지 않아 예전 버전과 다른 기기의 기록이 그대로 맞습니다. 이름과 단위가 글자 그대로 같을 때만 더합니다 |
| 조리 중 체크를 저장하지 않음 | 한 번 요리할 때만 필요한 상태라 기록과 동기화를 가볍게 둡니다 |
| 주소마다 html 을 미리 만듦 | GitHub Pages 는 주소 바꾸기를 지원하지 않습니다. `404.html` 만 두면 화면은 열려도 응답이 404 라서 검색과 상태 점검이 오류로 봅니다 |
| 사진을 복제하지 않음 | 파일마다 이용 조건이 다르므로 원본 주소와 저작자 표시를 그대로 씁니다 |
