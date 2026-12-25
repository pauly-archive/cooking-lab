# 운영

개발과 검사와 배포와 장애 대응 방법을 적습니다.

## 개발 명령

Node.js 22 에서 씁니다.

```bash
npm ci
```

```bash
npm run dev
```

```bash
npm run check
```

- `npm run check` 는 타입 검사와 린트와 테스트와 빌드를 차례로 돌립니다
- `npm ci` 를 하면 prepare 스크립트가 `.githooks` 를 git hook 경로로 등록합니다. pre-push 훅이 강제 push 와 원격 브랜치 삭제를 막습니다

## 워크플로

| 워크플로 | 파일 | 언제 | 하는 일 |
| --- | --- | --- | --- |
| CI and Deploy | `deploy.yml` | main push 와 PR 과 수동 실행 | 강제 push 감지와 커밋 메시지 검사와 타입 검사와 린트와 테스트와 빌드 뒤 main 이면 배포 |
| MFDS recipe preview | `mfds-recipes.yml` | 수동 실행만 | 식약처 전체 레시피를 검토용 아티팩트로 받음. 저장소에는 쓰지 않음. 인증키를 등록하지 않아 지금은 쓰지 않음 |

## 배포

1. main 에 push 하면 check 작업이 검사를 마치고 dist 를 아티팩트로 남깁니다
2. deploy 작업이 dist 를 gh-pages 브랜치에 일반 커밋으로 올립니다. 바뀐 내용이 없으면 커밋하지 않습니다
3. Pages 소스가 GitHub Actions 방식이면 공식 deploy-pages 액션으로 올리고 브랜치 방식이면 Pages 빌드를 요청한 뒤 방금 올린 커밋이 배포될 때까지 기다립니다
4. 배포가 끝나면 https://pauly-archive.github.io/cooking-lab/ 에 반영됩니다

강제 push 는 어디에서도 쓰지 않습니다. 강제 push 가 감지되면 CI 가 배포하지 않고 실패합니다.

## 커밋 규칙

- 메시지는 `type: 한국어 설명` 형식이고 scope 는 쓰지 않습니다
- type 은 feat 와 fix 와 docs 와 style 과 refactor 와 perf 와 test 와 build 와 ci 와 chore 와 revert 가운데 하나입니다
- `scripts/check-commits.mjs` 가 CI 에서 새 커밋을 검사합니다
- 작성자와 커미터는 실제로 작업한 AI 도구로 적습니다. 자세한 규칙은 AGENTS.md 에 있습니다

## 점검

- pauly-api 저장소의 Monitor 워크플로가 6시간마다 이 사이트의 첫 HTML 과 화면 스크립트와 요리 사전 자료 파일을 확인합니다
- 실패하면 pauly-api 저장소에 monitor 라벨 이슈가 열립니다
- 빌드가 만드는 `routes.json` 에 200 이어야 하는 주소가 모두 있습니다. pauly-api 의 주간 링크 점검이 이 파일을 읽습니다. 경로를 더하면 `src/staticPages.ts` 만 고치면 이 파일에도 들어갑니다

## 문제가 생겼을 때

| 증상 | 확인할 곳 | 대응 |
| --- | --- | --- |
| 사이트가 열리지 않음 | 이 저장소 Actions 의 CI and Deploy 기록과 Settings 의 Pages | 실패한 단계를 고쳐 다시 push 합니다 |
| 최근 배포 뒤 화면이 깨짐 | 마지막 커밋 | 그 커밋을 `git revert` 해서 main 에 일반 push 합니다 |
| 공개 레시피를 못 불러옴 | 브라우저 개발자 도구의 네트워크 | 화면 스크립트와 묶음 파일 배포가 어긋난 경우라 다시 배포하면 대개 풀립니다 |
| 요리 사전을 못 불러옴 | `data/dishes.json` 응답 | 파일이 배포에 들어갔는지 봅니다 |
| 동기화 오류 | pauly-api 의 `/health` 와 `/ready` | 서버가 돌아오면 앱이 다시 맞춥니다. 브라우저 기록은 그대로입니다 |

## 자료 갱신

- 요리 사전은 `node scripts/fetch-wikidata-dishes.mjs` 로 다시 받습니다. 받은 뒤 `npm run check` 와 화면 점검을 하고 README 의 개수를 고칩니다
- 위키북스와 NHLBI 레시피도 각 스크립트로 다시 받고 번역 파일과 개수가 맞는지 테스트로 확인합니다
- 자세한 출처와 규칙은 [DATA.md](DATA.md) 와 AGENTS.md 에 있습니다
