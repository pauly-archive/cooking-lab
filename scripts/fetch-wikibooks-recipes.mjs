// 위키북스 요리책의 한식 레시피(Category:Korean recipes)를 받아 src/data/wikibooks-recipes.json 으로 정리합니다.
// 이용 조건: CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0/
// 문서마다 판 번호를 남겨 어느 판을 옮겼는지 알 수 있게 합니다. 사진은 받지 않습니다.
// 위키북스는 짧은 시간에 요청이 몰리면 429로 막으므로 요청은 두 번만 보내고, 막히면 기다렸다 다시 보냅니다.
// 실행: node scripts/fetch-wikibooks-recipes.mjs  (Node 22.18 이상, TypeScript 해석기를 그대로 불러옵니다)
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { parseRecipe, wikibooksId } from '../src/wikitext.ts';

const API = 'https://en.wikibooks.org/w/api.php';
const CATEGORY = 'Category:Korean recipes';
const UA = 'CookingLabBuild/1.0 (educational static site)';
const outPath = new URL('../src/data/wikibooks-recipes.json', import.meta.url);
const koPath = new URL('../src/data/wikibooks-recipes-ko.json', import.meta.url);
const pause = (s) => new Promise((ok) => setTimeout(ok, s * 1000));

async function api(params) {
  const url = API + '?' + new URLSearchParams({ format: 'json', formatversion: '2', ...params });
  for (let attempt = 1; attempt <= 4; attempt++) {
    const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
    if (r.status === 429 || r.status >= 500) {
      const wait = Math.min(180, Number(r.headers.get('retry-after')) || 45 * attempt);
      console.log(`응답 ${r.status}, ${wait}초 뒤 다시 요청합니다`);
      await pause(wait);
      continue;
    }
    if (!r.ok) throw Error('HTTP ' + r.status);
    return r.json();
  }
  throw Error('요청 제한이 풀리지 않았습니다. 나중에 다시 실행해 주세요.');
}

const link = (title, extra) => `https://en.wikibooks.org/w/index.php?title=${encodeURIComponent(title.replace(/ /g, '_')).replace(/%3A/g, ':')}&${extra}`;

// 1. 이용 조건과 분류 목록을 한 번에 받습니다
const first = await api({ action: 'query', meta: 'siteinfo', siprop: 'rightsinfo', list: 'categorymembers', cmtitle: CATEGORY, cmnamespace: '102', cmlimit: '100' });
const rights = first.query.rightsinfo;
if (!/Attribution-Share ?Alike 4\.0/i.test(rights.text)) throw Error('이용 조건이 CC BY-SA 4.0 이 아닙니다: ' + rights.text);
const titles = first.query.categorymembers.map((m) => m.title);
if (!titles.length || titles.length > 50) throw Error('분류 문서 수를 확인해 주세요: ' + titles.length);

// 2. 모든 문서의 최신 판을 한 번에 받습니다
await pause(2);
const pages = (await api({ action: 'query', prop: 'revisions|info', rvprop: 'content|ids|timestamp', rvslots: 'main', titles: titles.join('|') })).query.pages;

const recipes = [];
for (const p of pages) {
  const rev = p.revisions?.[0];
  if (!rev) continue;
  const parsed = parseRecipe(rev.slots.main.content);
  if (!parsed.ingredients.length || !parsed.steps.length) {
    console.log('재료나 순서가 없어 뺍니다:', p.title);
    continue;
  }
  recipes.push({
    id: wikibooksId(p.title),
    page: p.title,
    title: p.title.replace(/^Cookbook:/, ''),
    revid: rev.revid,
    revisionTime: rev.timestamp,
    url: link(p.title, 'oldid=' + rev.revid),
    historyUrl: link(p.title, 'action=history'),
    ...parsed,
  });
}

// 3. 분류에서 빠진 문서도 이미 옮긴 판은 지우지 않고 남깁니다
const old = existsSync(outPath) ? JSON.parse(readFileSync(outPath, 'utf8')) : null;
for (const r of old?.recipes ?? []) {
  if (!recipes.some((x) => x.id === r.id)) {
    console.log('분류에서 빠졌지만 기존 판을 남깁니다:', r.page);
    recipes.push(r);
  }
}
recipes.sort((a, b) => a.id.localeCompare(b.id));
if (recipes.length < (old?.recipes.length ?? 1)) throw Error('레시피 수가 줄었습니다');

// 4. 번역 파일과 판 번호가 다른 레시피를 알려 줍니다. 판이 다르면 화면은 영문 원문을 보여 줍니다
const ko = existsSync(koPath) ? JSON.parse(readFileSync(koPath, 'utf8')).recipes : {};
for (const r of recipes) {
  if (!ko[r.id]) console.log('번역 없음:', r.id);
  else if (ko[r.id].revid !== r.revid) console.log('원문 판이 바뀌어 번역 확인 필요:', r.id, ko[r.id].revid, '→', r.revid);
}

const data = {
  source: {
    name: '위키북스 요리책',
    url: 'https://en.wikibooks.org/wiki/Category:Korean_recipes',
    category: CATEGORY,
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    fetchedAt: new Date().toISOString().slice(0, 10),
  },
  recipes,
};
if (old && JSON.stringify(old.recipes) === JSON.stringify(recipes)) {
  console.log('변경 없음');
} else {
  writeFileSync(new URL(outPath.href + '.tmp'), JSON.stringify(data, null, 1) + '\n');
  renameSync(new URL(outPath.href + '.tmp'), outPath);
  console.log(`레시피 ${recipes.length}개를 저장했습니다`);
}
