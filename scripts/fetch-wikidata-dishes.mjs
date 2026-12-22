// 요리 사전 자료를 위키데이터에서 받아 public/data/dishes.json 으로 정리합니다.
// 항목 이름, 설명, 분류, 재료는 위키데이터 CC0 자료입니다. 위키백과 본문은 가져오지 않고 주소만 남깁니다.
// 사진은 위키미디어 공용에서 파일마다 이용 조건과 지은이가 확인될 때만 씁니다.
// 위키미디어 API는 짧은 시간에 요청이 몰리면 429로 막으므로 여러 항목을 한 요청에 묶고 사이에 쉽니다.
// 실행: node scripts/fetch-wikidata-dishes.mjs
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

const UA = 'CookingLabBuild/1.0 (educational static site)';
const outPath = new URL('../public/data/dishes.json', import.meta.url);
const pause = (s) => new Promise((ok) => setTimeout(ok, s * 1000));
const KOREAN_CUISINE = 'Q647500';
const FOOD = 'Q2095';
// 분류로 보여 줄 필요가 없는 넓은 분류
const GENERIC = new Set(['Q2095', 'Q746549', 'Q19861951', 'Q8195619', KOREAN_CUISINE]);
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

const sparql = async (query) => {
  const j = await request('https://query.wikidata.org/sparql', {
    method: 'POST',
    headers: { Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ query, format: 'json' }),
  });
  await pause(1.5);
  return j.results.bindings.map((b) => b.item.value.split('/').pop());
};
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
const values = (e, p) =>
  (e.claims?.[p] || [])
    .filter((s) => s.rank !== 'deprecated' && s.mainsnak?.datavalue)
    .sort((a, b) => Number(b.rank === 'preferred') - Number(a.rank === 'preferred'))
    .map((s) => s.mainsnak.datavalue.value.id || s.mainsnak.datavalue.value);

// 1. 한식 후보: 요리 분류가 한식이거나 한식의 일부이거나 원산지가 한국인 음식, 그리고 한식 요리의 하위 항목
const candidates = new Set([
  ...(await sparql(`SELECT DISTINCT ?item WHERE { ?item wdt:P2012 wd:${KOREAN_CUISINE} . }`)),
  ...(await sparql(`SELECT DISTINCT ?item WHERE { ?item wdt:P361 wd:${KOREAN_CUISINE} . }`)),
  ...(await sparql(`SELECT DISTINCT ?item WHERE { ?c wdt:P2012 wd:${KOREAN_CUISINE} . ?item wdt:P279|wdt:P31 ?c . }`)),
  ...(await sparql(`SELECT DISTINCT ?item WHERE {
    VALUES ?country { wd:Q884 wd:Q423 wd:Q18097 }
    ?item wdt:P495 ?country . ?item wdt:P31|wdt:P279 ?cls . ?cls wdt:P279* wd:${FOOD} .
    hint:Prior hint:gearing "forward" .
  }`)),
]);
console.log('후보', candidates.size);
if (candidates.size < 300) throw Error('후보가 너무 적습니다. 질의를 확인해 주세요.');

// 2. 음식 분류에 속하는지 확인합니다. 음식점처럼 요리 분류만 한식인 항목을 뺍니다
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
    e.labels?.ko?.value &&
    !PRODUCTS.has(e.id) &&
    !values(e, 'P176').length && // 제조사
    !values(e, 'P1716').length && // 상표
    !values(e, 'P127').length && // 소유자
    !values(e, 'P856').length && // 공식 누리집
    !values(e, 'P31').some((t) => NOT_DISH.has(t)),
);
console.log('사전 항목', dishes.length);

// 4. 분류와 재료 이름을 한국어로 받습니다
const refIds = new Set(dishes.flatMap((e) => [...values(e, 'P31'), ...values(e, 'P279'), ...values(e, 'P186')]).filter((x) => /^Q\d+$/.test(x)));
const labels = {};
for (const ids of chunks([...refIds], 50)) {
  const j = await api('www.wikidata.org', { action: 'wbgetentities', ids: ids.join('|'), props: 'labels', languages: 'ko|en' });
  for (const e of Object.values(j.entities)) labels[e.id] = { ko: e.labels?.ko?.value || '', en: e.labels?.en?.value || '' };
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
const name = (id) => tidy(labels[id]?.ko);
const list = dishes
  .map((e) => {
    const kinds = [...new Set([...values(e, 'P31'), ...values(e, 'P279')].filter((t) => !GENERIC.has(t)).map(name).filter(Boolean))];
    const materials = [...new Set(values(e, 'P186').map((m) => tidy(labels[m]?.ko || labels[m]?.en)).filter(Boolean))];
    const ko = tidy(e.descriptions?.ko?.value);
    const title = e.sitelinks?.kowiki?.title;
    return {
      id: e.id,
      name: tidy(e.labels.ko.value),
      en: tidy(e.labels?.en?.value),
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
    rule: '요리 분류가 한식이거나 한식의 일부이거나 원산지가 대한민국, 조선민주주의인민공화국, 한국인 음식 중 한국어 이름이 있는 항목. 음식점, 상표, 제조사가 있는 상품은 뺍니다.',
  },
  images: { name: '위키미디어 공용', url: 'https://commons.wikimedia.org/', note: '사진마다 지은이와 이용 조건을 따로 적습니다.' },
  dishes: list,
};
writeFileSync(new URL(outPath.href + '.tmp'), JSON.stringify(data) + '\n');
renameSync(new URL(outPath.href + '.tmp'), outPath);
console.log(`항목 ${list.length}개, 사진 ${list.filter((d) => d.image).length}개, 설명 ${list.filter((d) => d.desc).length}개, 위키백과 ${list.filter((d) => d.wiki).length}개`);
