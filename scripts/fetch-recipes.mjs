// 식품의약품안전처 조리식품의 레시피 DB (COOKRCP01) 를 받아 src/data/recipes.json 으로 정리합니다.
// 출처: 공공데이터포털 https://www.data.go.kr/data/15060073/openapi.do  이용허락범위 제한 없음, 무료
// API 안내: https://www.foodsafetykorea.go.kr/api/openApiInfo.do?svc_no=COOKRCP01
//
// 사용법: FOODSAFETY_API_KEY=<인증키> node scripts/fetch-recipes.mjs
// 인증키가 없으면 공개 예시 키 sample 로 5건만 받습니다. 인증키는 GitHub Secrets 에만 두고 코드에 적지 않습니다.
// 이미지 경로는 받지 않습니다. 원문 사이트의 저작권 표시와 이미지 이용 조건을 확인하지 못했기 때문입니다.
import { writeFileSync } from 'node:fs';
import { normalize } from './recipe-normalize.mjs';

const key = process.env.FOODSAFETY_API_KEY || 'sample';
const UA = 'MusicLabBuild/1.0 (educational static site)';
const PAGE = key === 'sample' ? 5 : 1000; // 한 번에 최대 1000건 (API 안내 ERROR-336)

async function page(start, end) {
  const url = `https://openapi.foodsafetykorea.go.kr/api/${encodeURIComponent(key)}/COOKRCP01/json/${start}/${end}`;
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j = await res.json();
  const r = j.COOKRCP01;
  if (!r || r.RESULT?.CODE !== 'INFO-000') throw new Error(`API 응답 오류: ${r?.RESULT?.CODE ?? '알 수 없음'} ${r?.RESULT?.MSG ?? ''}`);
  return { rows: r.row ?? [], total: Number(r.total_count) };
}

const first = await page(1, PAGE);
let rows = first.rows;
if (key !== 'sample') {
  for (let s = PAGE + 1; s <= first.total; s += PAGE) {
    await new Promise((r) => setTimeout(r, 1000)); // 서버 부담을 줄이려고 1초씩 쉽니다
    rows = rows.concat((await page(s, Math.min(s + PAGE - 1, first.total))).rows);
  }
}
const recipes = rows.map(normalize).filter((r) => r && r.ingredients.length && r.steps.length);
const out = {
  source: {
    name: '식품의약품안전처 조리식품의 레시피 DB',
    url: 'https://www.data.go.kr/data/15060073/openapi.do',
    license: '공공데이터포털 이용허락범위 제한 없음',
    fetchedAt: new Date().toISOString().slice(0, 10),
    total: first.total,
    included: recipes.length,
  },
  recipes,
};
writeFileSync(new URL('../src/data/recipes.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log(`레시피 ${recipes.length}건을 저장했습니다 (전체 ${first.total}건)`);
