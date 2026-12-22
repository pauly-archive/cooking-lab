// 위키북스 요리책 레시피를 받아 src/data/wikibooks-recipes.json 으로 정리합니다.
// 한식은 Category:Korean recipes 의 문서를 모두 받습니다.
// 다른 나라 레시피는 재료와 순서가 온전하고 이 사이트의 다른 공개 레시피와 겹치지 않는 문서만 골라 아래 PICKS 에 적어 둡니다.
// 나라와 요리 종류는 위키북스 분류를 따르며, 고른 문서가 그 분류에서 빠지면 새로 받지 않고 이미 옮긴 판을 남깁니다.
// 이용 조건: CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0/
// 문서마다 판 번호를 남겨 어느 판을 옮겼는지 알 수 있게 합니다. 사진은 받지 않습니다.
// 위키북스는 짧은 시간에 요청이 몰리면 429로 막으므로 요청을 최소로 묶어 보내고, 막히면 기다렸다 다시 보냅니다.
// 실행: node scripts/fetch-wikibooks-recipes.mjs  (Node 22.18 이상, TypeScript 해석기를 그대로 불러옵니다)
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { parseRecipe, wikibooksId } from '../src/wikitext.ts';

const API = 'https://en.wikibooks.org/w/api.php';
const UA = 'CookingLabBuild/1.0 (educational static site)';
const outPath = new URL('../src/data/wikibooks-recipes.json', import.meta.url);
const koPath = new URL('../src/data/wikibooks-recipes-ko.json', import.meta.url);
const pause = (s) => new Promise((ok) => setTimeout(ok, s * 1000));

/** 분류마다 이 사이트의 요리 종류와 나라 이름을 정합니다. pages 가 없으면 분류 전체를 받습니다 */
const PICKS = [
  { category: 'Korean recipes', cuisine: '한식', country: '한국' },
  { category: 'Japanese recipes', cuisine: '일식', country: '일본', pages: ['Gyudon (Japanese Beef and Rice Bowl)', 'Tonkatsu', 'Okonomiyaki (Japanese Savory Pancake)', 'Meat and Potatoes in Broth (Niku Jaga)'] },
  { category: 'Chinese recipes', cuisine: '중식', country: '중국', pages: ['Mapo Tofu', 'Kung Pao Chicken', 'Hot and Sour Soup', 'Hongshao Rou (Red Braised Pork Belly)'] },
  { category: 'Thai recipes', cuisine: '동남아', country: '태국', pages: ['Pad Thai', 'Tom Yum Gai', 'Pad Kra Pao Gai (Thai Basil Chicken Stir Fry)'] },
  { category: 'Vietnamese recipes', cuisine: '동남아', country: '베트남', pages: ['Phở Bò (Vietnamese Beef Noodle Soup)'] },
  { category: 'Indonesian recipes', cuisine: '동남아', country: '인도네시아', pages: ['Nasi Goreng (Indonesian Fried Rice)', 'Rendang (Indonesian Beef and Coconut Stew)'] },
  { category: 'Filipino recipes', cuisine: '동남아', country: '필리핀', pages: ['Lumpiang Shanghai (Filipino Pork Spring Rolls)'] },
  { category: 'Malaysian recipes', cuisine: '동남아', country: '말레이시아', pages: ['Pork Spare Rib Soup (Bah Kut Teh)'] },
  { category: 'Italian recipes', cuisine: '양식', country: '이탈리아', pages: ['Spaghetti alla Carbonara', 'Spaghetti alla Puttanesca', 'Risotto ai Funghi', 'Tiramisù'] },
  { category: 'French recipes', cuisine: '양식', country: '프랑스', pages: ['Ratatouille I', 'French Onion Soup', 'Croque Monsieur'] },
  { category: 'Spanish recipes', cuisine: '양식', country: '스페인', pages: ['Gazpacho', 'Paella Valenciana', 'Spanish Potato Omelette', 'Gambas al Ajillo (Garlic Shrimp)'] },
  { category: 'Greek recipes', cuisine: '양식', country: '그리스', pages: ['Tzatziki'] },
  { category: 'German recipes', cuisine: '양식', country: '독일', pages: ['German Potato Salad'] },
  { category: 'Mexican recipes', cuisine: '기타', country: '멕시코', pages: ['Pico de Gallo', 'Huevos Rancheros'] },
  { category: 'Indian recipes', cuisine: '기타', country: '인도', pages: ['Indian Butter Chicken I', 'Tadka Dhal (Spiced Lentil Curry) II', 'Naan'] },
];

async function api(params) {
  const body = new URLSearchParams({ format: 'json', formatversion: '2', ...params });
  for (let attempt = 1; attempt <= 4; attempt++) {
    // 제목이 많아 주소가 길어지므로 POST 로 보냅니다. 읽기 요청이라 인증은 쓰지 않습니다
    const r = await fetch(API, { method: 'POST', body, headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60000) });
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

// 1. 이용 조건과 분류 전체를 받는 분류의 문서 목록을 한 번에 받습니다
const whole = PICKS.filter((p) => !p.pages);
if (whole.length !== 1) throw Error('분류 전체를 받는 분류는 하나만 둡니다');
const first = await api({ action: 'query', meta: 'siteinfo', siprop: 'rightsinfo', list: 'categorymembers', cmtitle: 'Category:' + whole[0].category, cmnamespace: '102', cmlimit: '100' });
const rights = first.query.rightsinfo;
if (!/Attribution-Share ?Alike 4\.0/i.test(rights.text)) throw Error('이용 조건이 CC BY-SA 4.0 이 아닙니다: ' + rights.text);
const wanted = new Map();
for (const m of first.query.categorymembers) wanted.set(m.title, whole[0]);
if (!wanted.size || wanted.size > 50) throw Error('분류 문서 수를 확인해 주세요: ' + wanted.size);
for (const p of PICKS) for (const t of p.pages ?? []) wanted.set('Cookbook:' + t, p);

// 2. 문서의 최신 판과 위키북스 분류를 50개씩 묶어 받습니다
const titles = [...wanted.keys()];
const pages = [];
for (let i = 0; i < titles.length; i += 50) {
  await pause(2);
  const j = await api({
    action: 'query', prop: 'revisions|categories', rvprop: 'content|ids|timestamp', rvslots: 'main',
    clcategories: PICKS.map((p) => 'Category:' + p.category).join('|'), cllimit: 'max', titles: titles.slice(i, i + 50).join('|'),
  });
  if (j.continue) throw Error('응답이 나뉘어 왔습니다. 한 번에 받는 문서 수를 줄여 주세요');
  pages.push(...j.query.pages);
}

const recipes = [];
for (const p of pages) {
  const pick = wanted.get(p.title);
  const rev = p.revisions?.[0];
  if (!pick || !rev) {
    console.log('문서를 찾지 못했습니다:', p.title);
    continue;
  }
  const category = 'Category:' + pick.category;
  if (!(p.categories ?? []).some((c) => c.title === category)) {
    console.log(`${category} 분류에서 빠져 새로 받지 않습니다:`, p.title);
    continue;
  }
  const parsed = parseRecipe(rev.slots.main.content);
  if (!parsed.ingredients.length || !parsed.steps.length) {
    console.log('재료나 순서가 없어 뺍니다:', p.title);
    continue;
  }
  recipes.push({
    id: wikibooksId(p.title),
    page: p.title,
    title: p.title.replace(/^Cookbook:/, ''),
    cuisine: pick.cuisine,
    country: pick.country,
    category,
    revid: rev.revid,
    revisionTime: rev.timestamp,
    url: link(p.title, 'oldid=' + rev.revid),
    historyUrl: link(p.title, 'action=history'),
    ...parsed,
  });
}

// 3. 분류에서 빠지거나 받지 못한 문서도 이미 옮긴 판은 지우지 않고 남깁니다
const old = existsSync(outPath) ? JSON.parse(readFileSync(outPath, 'utf8')) : null;
for (const r of old?.recipes ?? []) {
  if (!recipes.some((x) => x.id === r.id)) {
    console.log('이번에 받지 않았지만 기존 판을 남깁니다:', r.page);
    recipes.push(r);
  }
}
recipes.sort((a, b) => a.id.localeCompare(b.id));
if (recipes.length < (old?.recipes.length ?? 1)) throw Error('레시피 수가 줄었습니다');
if (new Set(recipes.map((r) => r.id)).size !== recipes.length) throw Error('레시피 ID가 겹칩니다');

// 4. 번역 파일과 판 번호가 다른 레시피를 알려 줍니다. 판이 다르면 화면은 영문 원문을 보여 줍니다
const ko = existsSync(koPath) ? JSON.parse(readFileSync(koPath, 'utf8')).recipes : {};
for (const r of recipes) {
  if (!ko[r.id]) console.log('번역 없음:', r.id);
  else if (ko[r.id].revid !== r.revid) console.log('원문 판이 바뀌어 번역 확인 필요:', r.id, ko[r.id].revid, '→', r.revid);
}

const data = {
  source: {
    name: '위키북스 요리책',
    url: 'https://en.wikibooks.org/wiki/Cookbook:Cuisines',
    categories: PICKS.map((p) => 'Category:' + p.category),
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    fetchedAt: new Date().toISOString().slice(0, 10),
  },
  recipes,
};
if (old && JSON.stringify(old.recipes) === JSON.stringify(recipes) && JSON.stringify(old.source.categories) === JSON.stringify(data.source.categories)) {
  console.log('변경 없음');
} else {
  writeFileSync(new URL(outPath.href + '.tmp'), JSON.stringify(data, null, 1) + '\n');
  renameSync(new URL(outPath.href + '.tmp'), outPath);
  console.log(`레시피 ${recipes.length}개를 저장했습니다`);
}
