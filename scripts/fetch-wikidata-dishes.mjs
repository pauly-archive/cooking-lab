// 요리 사전 자료를 위키데이터에서 받아 public/data/dishes.json 으로 정리합니다.
// 항목 이름, 설명, 분류, 재료는 위키데이터 CC0 자료입니다. 위키백과 본문은 가져오지 않고 주소만 남깁니다.
// 사진은 위키미디어 공용에서 파일마다 이용 조건과 지은이가 확인될 때만 씁니다.
// 위키미디어 API는 짧은 시간에 요청이 몰리면 429로 막으므로 여러 항목을 한 요청에 묶고 사이에 쉽니다.
// 실행: node scripts/fetch-wikidata-dishes.mjs
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

const UA = 'CookingLabBuild/1.0 (educational static site)';
const outPath = new URL('../public/data/dishes.json', import.meta.url);
const pause = (s) => new Promise((ok) => setTimeout(ok, s * 1000));
const FOOD = 'Q2095';
const DISH = 'Q746549';
/**
 * 나라마다 위키데이터의 그 나라 요리 항목과 원산지로 쓰는 나라 항목입니다. ID는 영어 이름과 나라 속성으로 확인했습니다.
 * 원산지 질의는 한국만 음식 전체를 받고, 다른 나라는 와인, 올리브 품종, 농산물 같은 항목이 많아 요리 분류에 속하는 항목만 받습니다.
 * min 은 질의가 잘못됐을 때 알아채려는 최소 후보 수입니다.
 */
const COUNTRIES = [
  { name: '한국', cuisine: 'Q647500', origin: ['Q884', 'Q423', 'Q18097'], originClass: FOOD, min: 300 },
  { name: '일본', cuisine: 'Q234138', origin: ['Q17'], originClass: DISH, min: 100 },
  { name: '중국', cuisine: 'Q10876842', origin: ['Q148', 'Q29520'], originClass: DISH, min: 100 },
  { name: '태국', cuisine: 'Q841984', origin: ['Q869'], originClass: DISH, min: 20 },
  { name: '베트남', cuisine: 'Q826059', origin: ['Q881'], originClass: DISH, min: 20 },
  { name: '인도네시아', cuisine: 'Q787497', origin: ['Q252'], originClass: DISH, min: 50 },
  { name: '필리핀', cuisine: 'Q1520796', origin: ['Q928'], originClass: DISH, min: 20 },
  { name: '말레이시아', cuisine: 'Q772247', origin: ['Q833'], originClass: DISH, min: 20 },
  { name: '이탈리아', cuisine: 'Q192786', origin: ['Q38'], originClass: DISH, min: 100 },
  { name: '프랑스', cuisine: 'Q6661', origin: ['Q142'], originClass: DISH, min: 50 },
  { name: '스페인', cuisine: 'Q622512', origin: ['Q29'], originClass: DISH, min: 30 },
  { name: '그리스', cuisine: 'Q744027', origin: ['Q41'], originClass: DISH, min: 20 },
  { name: '독일', cuisine: 'Q47629', origin: ['Q183'], originClass: DISH, min: 30 },
  { name: '멕시코', cuisine: 'Q207965', origin: ['Q96'], originClass: DISH, min: 30 },
  { name: '인도', cuisine: 'Q192087', origin: ['Q668'], originClass: DISH, min: 30 },
];
// 분류로 보여 줄 필요가 없는 넓은 분류와 나라 요리 항목. 나라는 따로 보여 줍니다
const GENERIC = new Set(['Q2095', 'Q746549', 'Q19861951', 'Q8195619', ...COUNTRIES.map((c) => c.cuisine)]);
// 음식점, 상표는 사전에 넣지 않습니다
const NOT_DISH = new Set(['Q11707', 'Q41796336', 'Q431289', 'Q16323605', 'Q167270', 'Q2519914']);
// 제조사나 상표 정보가 비어 있어 걸러지지 않는 상품 이름입니다. 사람이 확인해 뺐습니다
const PRODUCTS = new Set(['Q13577382', 'Q12599371', 'Q871311']);

async function request(url, init = {}) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    let r;
    try {
      r = await fetch(url, { ...init, headers: { 'User-Agent': UA, ...init.headers }, signal: AbortSignal.timeout(70000) });
    } catch (e) {
      console.log(`연결 오류 ${e.message}, ${10 * attempt}초 뒤 다시 요청합니다`);
      await pause(10 * attempt);
      continue;
    }
    if (r.status === 429 || r.status >= 500) {
      const wait = Math.min(180, Number(r.headers.get('retry-after')) || 30 * attempt);
      console.log(`응답 ${r.status}, ${wait}초 뒤 다시 요청합니다`);
      await pause(wait);
      continue;
    }
    if (!r.ok) throw Error('HTTP ' + r.status + ' ' + url.slice(0, 80));
    try {
      return await r.json();
    } catch (e) {
      console.log(`응답이 중간에 끊겼습니다 ${e.message}, 다시 요청합니다`);
      await pause(10 * attempt);
    }
  }
  throw Error('요청 제한이 풀리지 않았습니다. 나중에 다시 실행해 주세요.');
}

const sparqlRows = async (query) => {
  const j = await request('https://query.wikidata.org/sparql', {
    method: 'POST',
    headers: { Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ query, format: 'json' }),
  });
  await pause(1.5);
  return j.results.bindings;
};
const sparql = async (query) => (await sparqlRows(query)).map((b) => b.item.value.split('/').pop());
const api = async (host, params) => {
  const j = await request(`https://${host}/w/api.php?` + new URLSearchParams({ format: 'json', formatversion: '2', ...params }));
  if (j.error) throw Error(JSON.stringify(j.error));
  await pause(1);
  return j;
};
const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const plain = (s) =>
  (s || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(+n, 0x10ffff)))
    .replace(/\s+/g, ' ')
    .trim();
// 이 사이트는 가운데점을 쓰지 않으므로 위키데이터 이름의 가운데점은 쉼표로 바꿉니다
const tidy = (s) => (s || '').replace(/\s*[·ㆍ・]\s*/g, ', ').trim();
// 한국어 이름 자리에 이탈리아어나 일본어 이름을 그대로 넣은 항목이 있어 한글이 들어 있는 이름만 한국어 이름으로 봅니다
const HANGUL = /[\uAC00-\uD7A3]/;
const korean = (s) => (HANGUL.test(s || '') ? s : '');
// 목록 문서나 동음이의어 문서에 붙는 위키 관리용 설명이 요리 항목에 잘못 붙은 경우가 있어 설명으로 쓰지 않습니다
const META_DESC = /^(위키미디어|위키백과) (목록 항목|동음이의어 문서|분류)$/;
const values = (e, p) =>
  (e.claims?.[p] || [])
    .filter((s) => s.rank !== 'deprecated' && s.mainsnak?.datavalue)
    .sort((a, b) => Number(b.rank === 'preferred') - Number(a.rank === 'preferred'))
    .map((s) => s.mainsnak.datavalue.value.id || s.mainsnak.datavalue.value);

// 1. 나라마다 후보를 모읍니다: 요리 분류가 그 나라 요리이거나 그 일부인 항목, 그런 요리의 하위 항목, 원산지가 그 나라인 음식이나 요리
//    한국어 이름이 없는 항목은 사전에 넣지 않으므로 질의에서 미리 거릅니다
const KO = '?item rdfs:label ?kl . FILTER(LANG(?kl) = "ko")';
const countryOf = new Map();
for (const c of COUNTRIES) {
  const found = new Set([
    ...(await sparql(`SELECT DISTINCT ?item WHERE { ?item wdt:P2012 wd:${c.cuisine} . ${KO} }`)),
    ...(await sparql(`SELECT DISTINCT ?item WHERE { ?item wdt:P361 wd:${c.cuisine} . ${KO} }`)),
    ...(await sparql(`SELECT DISTINCT ?item WHERE { ?x wdt:P2012 wd:${c.cuisine} . ?item wdt:P279|wdt:P31 ?x . ${KO} }`)),
    ...(await sparql(`SELECT DISTINCT ?item WHERE {
      VALUES ?country { ${c.origin.map((x) => 'wd:' + x).join(' ')} }
      ?item wdt:P495 ?country . ?item wdt:P31|wdt:P279 ?cls . ?cls wdt:P279* wd:${c.originClass} .
      hint:Prior hint:gearing "forward" . ${KO}
    }`)),
  ]);
  console.log(c.name, '후보', found.size);
  if (found.size < c.min) throw Error(`${c.name} 후보가 너무 적습니다. 질의를 확인해 주세요.`);
  for (const id of found) countryOf.set(id, [...(countryOf.get(id) ?? []), c.name]);
}
const candidates = new Set(countryOf.keys());
console.log('후보', candidates.size);

// 2. 음식 분류에 속하는지 확인합니다. 음식점처럼 요리 분류만 그 나라 요리인 항목을 뺍니다
const food = new Set();
for (const ids of chunks([...candidates], 60)) {
  const q = `SELECT DISTINCT ?item WHERE { VALUES ?item { ${ids.map((x) => 'wd:' + x).join(' ')} } ?item wdt:P31|wdt:P279 ?c . ?c wdt:P279* wd:${FOOD} . hint:Prior hint:gearing "forward" . }`;
  for (const id of await sparql(q)) food.add(id);
}
console.log('음식', food.size);

// 3. 항목 내용을 받습니다
const entities = {};
for (const ids of chunks([...food], 50)) {
  const j = await api('www.wikidata.org', { action: 'wbgetentities', ids: ids.join('|'), props: 'labels|descriptions|claims|sitelinks', languages: 'ko|en', sitefilter: 'kowiki' });
  Object.assign(entities, j.entities);
}
const dishes = Object.values(entities).filter(
  (e) =>
    korean(e.labels?.ko?.value) &&
    !PRODUCTS.has(e.id) &&
    !values(e, 'P176').length && // 제조사
    !values(e, 'P1716').length && // 상표
    !values(e, 'P127').length && // 소유자
    !values(e, 'P856').length && // 공식 누리집
    !values(e, 'P31').some((t) => NOT_DISH.has(t)),
);
console.log('사전 항목', dishes.length);

// 4. 분류와 재료 이름을 한국어로 받습니다. 이름만 필요하므로 질의 하나에 여러 항목을 묶어 요청 수를 줄입니다
//    학술 논문 항목은 위키데이터 질의 서비스의 기본 자료에 없어 이름이 비므로, 논문을 재료로 잘못 적은 경우는 재료에서 빠집니다
const refIds = new Set(dishes.flatMap((e) => [...values(e, 'P31'), ...values(e, 'P279'), ...values(e, 'P186')]).filter((x) => /^Q\d+$/.test(x)));
const labels = {};
for (const ids of chunks([...refIds], 400)) {
  const rows = await sparqlRows(`SELECT ?item ?ko ?en WHERE {
    VALUES ?item { ${ids.map((x) => 'wd:' + x).join(' ')} }
    OPTIONAL { ?item rdfs:label ?ko . FILTER(LANG(?ko) = "ko") }
    OPTIONAL { ?item rdfs:label ?en . FILTER(LANG(?en) = "en") }
  }`);
  for (const b of rows) labels[b.item.value.split('/').pop()] = { ko: b.ko?.value || '', en: b.en?.value || '' };
}

// 5. 사진의 이용 조건을 파일마다 확인합니다
const files = new Map();
for (const e of dishes) {
  const f = values(e, 'P18')[0];
  if (typeof f === 'string') files.set('File:' + f.replaceAll('_', ' '), e.id);
}
const images = {};
for (const titles of chunks([...files.keys()], 50)) {
  const j = await api('commons.wikimedia.org', { action: 'query', titles: titles.join('|'), prop: 'imageinfo', iiprop: 'url|extmetadata|mime', iiurlwidth: '320', redirects: '1' });
  const back = new Map([...(j.query.normalized || []), ...(j.query.redirects || [])].map((x) => [x.to, x.from]));
  for (const page of j.query.pages) {
    const title = back.get(page.title) || page.title;
    const id = files.get(title) || files.get(back.get(title));
    const info = page.imageinfo?.[0];
    const meta = info?.extmetadata;
    if (!id || !info || !meta || !['image/jpeg', 'image/png', 'image/webp'].includes(info.mime) || !info.thumburl || !info.descriptionurl) continue;
    const license = plain(meta.LicenseShortName?.value);
    const author = plain(meta.Artist?.value);
    const licenseUrl = (meta.LicenseUrl?.value || '').replace(/^http:/, 'https:');
    if (!author || !license || meta.Restrictions?.value) continue;
    const cc = /^CC BY(?:-SA)? [234]\.\d$/i.test(license) && /^https:\/\/creativecommons\.org\/licenses\/by(?:-sa)?\/[234]\.\d\/?$/i.test(licenseUrl);
    const pd = license === 'Public domain' && meta.Copyrighted?.value === 'False';
    const cc0 = license === 'CC0' && /^https:\/\/creativecommons\.org\/publicdomain\/zero\/1\.0\/?$/i.test(licenseUrl);
    if (!cc && !pd && !cc0) continue;
    // 추적용 꼬리표를 떼고 위키미디어의 기본 파일 주소로 씁니다
    const url = info.thumburl.split('?')[0].replace(/^https:\/\/thumb\.wikimedia\.org\//, 'https://upload.wikimedia.org/');
    if (!/^https:\/\/upload\.wikimedia\.org\//.test(url)) continue;
    images[id] = { url, page: info.descriptionurl, author: tidy(author).slice(0, 400), license, licenseUrl: licenseUrl || 'https://creativecommons.org/publicdomain/mark/1.0/' };
  }
}

// 6. 정리합니다
const name = (id) => tidy(korean(labels[id]?.ko));
const list = dishes
  .map((e) => {
    const kinds = [...new Set([...values(e, 'P31'), ...values(e, 'P279')].filter((t) => !GENERIC.has(t)).map(name).filter(Boolean))];
    const materials = [...new Set(values(e, 'P186').map((m) => tidy(korean(labels[m]?.ko) || labels[m]?.en || labels[m]?.ko)).filter(Boolean))];
    const ko = META_DESC.test(e.descriptions?.ko?.value || '') ? '' : tidy(e.descriptions?.ko?.value);
    const title = e.sitelinks?.kowiki?.title;
    return {
      id: e.id,
      name: tidy(e.labels.ko.value),
      en: tidy(e.labels?.en?.value),
      countries: countryOf.get(e.id),
      desc: ko,
      ...(ko ? {} : { descEn: tidy(e.descriptions?.en?.value) }),
      kinds,
      materials,
      ...(title ? { wiki: 'https://ko.wikipedia.org/wiki/' + encodeURIComponent(title.replaceAll(' ', '_')) } : {}),
      ...(images[e.id] ? { image: images[e.id] } : {}),
    };
  })
  .sort((a, b) => a.name.localeCompare(b.name, 'ko') || a.id.localeCompare(b.id));

if (new Set(list.map((d) => d.id)).size !== list.length) throw Error('항목 ID가 겹칩니다');
const old = existsSync(outPath) ? JSON.parse(readFileSync(outPath, 'utf8')) : null;
const missing = (old?.dishes || []).filter((d) => !list.some((x) => x.id === d.id));
if (missing.length) throw Error('이전 자료에 있던 항목이 빠졌습니다. 위키데이터에서 합쳐졌는지 확인한 뒤 직접 지워 주세요: ' + missing.map((d) => d.id + ' ' + d.name).join(', '));
if (old && JSON.stringify(old.dishes) === JSON.stringify(list)) {
  console.log('변경 없음');
  process.exit(0);
}
const data = {
  source: {
    name: '위키데이터',
    url: 'https://www.wikidata.org/wiki/Wikidata:Licensing',
    license: 'CC0 1.0',
    fetchedAt: new Date().toISOString().slice(0, 10),
    rule: '나라마다 요리 분류가 그 나라 요리이거나 그 요리의 일부인 음식, 그런 요리의 하위 항목, 원산지가 그 나라인 음식 가운데 한국어 이름이 한글로 적힌 항목. 원산지로 고를 때 한국은 대한민국, 조선민주주의인민공화국, 한국이 원산지인 음식을 모두 받고, 다른 나라는 와인과 농산물 품종 같은 항목이 많아 요리 분류에 속하는 항목만 받습니다. 음식점, 상표, 제조사가 있는 상품은 뺍니다.',
    countries: COUNTRIES.map((c) => ({ name: c.name, cuisine: c.cuisine })),
  },
  images: { name: '위키미디어 공용', url: 'https://commons.wikimedia.org/', note: '사진마다 지은이와 이용 조건을 따로 적습니다.' },
  dishes: list,
};
writeFileSync(new URL(outPath.href + '.tmp'), JSON.stringify(data) + '\n');
renameSync(new URL(outPath.href + '.tmp'), outPath);
console.log(`항목 ${list.length}개, 사진 ${list.filter((d) => d.image).length}개, 설명 ${list.filter((d) => d.desc).length}개, 위키백과 ${list.filter((d) => d.wiki).length}개`);
for (const c of COUNTRIES) console.log(c.name, list.filter((d) => d.countries.includes(c.name)).length);
