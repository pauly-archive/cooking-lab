/**
 * 요리 사전
 *
 * 위키데이터의 여러 나라 요리 항목을 이름, 설명, 분류, 재료, 나라로 찾습니다. 자료는 scripts/fetch-wikidata-dishes.mjs 가 만든
 * public/data/dishes.json 을 이 화면을 열 때 받습니다. 자료를 못 받아도 다른 화면은 그대로 동작합니다.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { matchesText, type Recipe } from './recipes';
import { isArrayOf, isObj, isStr } from './store';
import { Field, Note, PageHeader, TextLink } from './ui';

export interface DishImage {
  url: string;
  page: string;
  author: string;
  license: string;
  licenseUrl: string;
}
export interface Dish {
  id: string;
  name: string;
  en: string;
  desc: string;
  /** 한국어 설명이 없을 때만 있는 영어 설명 */
  descEn?: string;
  kinds: string[];
  materials: string[];
  /** 이 항목을 고른 나라. 예전 자료에는 없을 수 있습니다 */
  countries?: string[];
  wiki?: string;
  image?: DishImage;
}
/** 자료에 적힌 나라. region 은 유엔 통계국 M49 지역 구분이며 예전 자료에는 없을 수 있습니다 */
export interface DishCountry {
  name: string;
  cuisine: string;
  region?: string;
}
export interface DishData {
  source: { name: string; url: string; license: string; fetchedAt: string; rule: string; countries?: DishCountry[] };
  dishes: Dish[];
}

const https = (x: unknown) => isStr(x) && x.startsWith('https://');
const isImage = (x: unknown): x is DishImage =>
  isObj(x) && https(x.url) && https(x.page) && https(x.licenseUrl) && isStr(x.author) && !!x.author && isStr(x.license) && !!x.license;
export const isDish = (x: unknown): x is Dish =>
  isObj(x) &&
  isStr(x.id) &&
  /^Q\d+$/.test(x.id) &&
  isStr(x.name) &&
  !!x.name &&
  isStr(x.en) &&
  isStr(x.desc) &&
  (x.descEn === undefined || isStr(x.descEn)) &&
  isArrayOf(isStr)(x.kinds) &&
  isArrayOf(isStr)(x.materials) &&
  (x.countries === undefined || isArrayOf(isStr)(x.countries)) &&
  (x.wiki === undefined || https(x.wiki)) &&
  (x.image === undefined || isImage(x.image));
const isCountry = (x: unknown): x is DishCountry =>
  isObj(x) && isStr(x.name) && !!x.name && isStr(x.cuisine) && /^Q\d+$/.test(x.cuisine) && (x.region === undefined || (isStr(x.region) && !!x.region));
export const isDishData = (x: unknown): x is DishData =>
  isObj(x) &&
  isObj(x.source) &&
  isStr(x.source.fetchedAt) &&
  isStr(x.source.license) &&
  (x.source.countries === undefined || isArrayOf(isCountry)(x.source.countries)) &&
  isArrayOf(isDish)(x.dishes);

/** 고르기 목록에 둘 나라입니다. 자료에 적힌 순서를 따르고, 예전 자료처럼 순서가 없으면 항목에 붙은 나라를 모읍니다 */
export function dishCountries(data: DishData): string[] {
  const used = new Set(data.dishes.flatMap((d) => d.countries ?? []));
  const listed = (data.source.countries ?? []).map((c) => c.name).filter((n) => used.has(n));
  return [...listed, ...[...used].filter((n) => !listed.includes(n)).sort((a, b) => a.localeCompare(b, 'ko'))];
}

/** 나라 고르기를 지역별로 묶습니다. 지역은 자료에 처음 나온 순서를 따르고, 지역이 적히지 않은 나라는 묶지 않고 맨 뒤에 둡니다 */
export function countryGroups(data: DishData): { region: string; names: string[] }[] {
  const regionOf = new Map((data.source.countries ?? []).map((c) => [c.name, c.region ?? '']));
  const groups: { region: string; names: string[] }[] = [];
  for (const name of dishCountries(data)) {
    const region = regionOf.get(name) ?? '';
    const group = groups.find((g) => g.region === region);
    if (group) group.names.push(name);
    else groups.push({ region, names: [name] });
  }
  return [...groups.filter((g) => g.region), ...groups.filter((g) => !g.region)];
}

/** 이름, 영어 이름, 설명, 분류, 재료 가운데 하나라도 검색어를 담으면 보여 줍니다 */
export function dishMatches(d: Dish, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [d.name, d.en, d.desc, d.descEn ?? '', ...d.kinds, ...d.materials].some((s) => s.toLowerCase().includes(q));
}

/** 세 항목 이상에 붙은 분류만 고르기 목록에 둡니다. 많은 것부터 보여 줍니다 */
export function commonKinds(list: Dish[], min = 3): string[] {
  const count = new Map<string, number>();
  for (const d of list) for (const k of d.kinds) count.set(k, (count.get(k) ?? 0) + 1);
  return [...count]
    .filter(([, n]) => n >= min)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'))
    .map(([k]) => k);
}

const PAGE = 24;

export function DishesPage({ recipes }: { recipes: Recipe[] }) {
  const [data, setData] = useState<DishData | null>(null);
  const [failed, setFailed] = useState(false);
  // 레시피 화면의 요리 사전 링크는 ?id= 로 항목 하나를 엽니다
  const [params, setParams] = useSearchParams();
  const only = params.get('id') ?? '';
  const [text, setText] = useState('');
  const [kind, setKind] = useState('');
  const [country, setCountry] = useState('');
  const [page, setPage] = useState(0);
  // 사진을 못 불러오면 빈 상자 대신 사진과 사진 출처 줄을 숨깁니다
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    let alive = true;
    fetch(`${import.meta.env.BASE_URL}data/dishes.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j: unknown) => {
        if (!alive) return;
        if (isDishData(j)) setData(j);
        else setFailed(true);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);
  const countries = useMemo(() => (data ? dishCountries(data) : []), [data]);
  const groups = useMemo(() => (data ? countryGroups(data) : []), [data]);
  const inCountry = useMemo(() => (data ? data.dishes.filter((d) => !country || (d.countries ?? []).includes(country)) : []), [data, country]);
  // 분류 목록은 고른 나라 안에서 셉니다. 항목의 분류 단추로 고른 드문 분류도 목록에 보이게 둡니다
  const kinds = useMemo(() => {
    const common = commonKinds(inCountry);
    return kind && !common.includes(kind) ? [kind, ...common] : common;
  }, [inCountry, kind]);
  const shown = useMemo(
    () => (data ? (only ? data.dishes.filter((d) => d.id === only) : inCountry.filter((d) => dishMatches(d, text) && (!kind || d.kinds.includes(kind)))) : []),
    [data, inCountry, text, kind, only],
  );
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const current = Math.min(page, pages - 1);
  // 이름 검색으로 찾는 레시피 수와, 표기가 달라 검색에 안 걸리지만 이 항목에 연결된 레시피입니다
  const recipeLinks = (d: Dish) => {
    const found = recipes.filter((r) => matchesText(r, d.name));
    return { n: found.length, direct: recipes.filter((r) => r.dishId === d.id && !found.includes(r)) };
  };

  return (
    <>
      <PageHeader title="요리 사전" desc="위키데이터에 있는 여러 나라 요리 항목을 이름, 설명, 분류, 재료, 나라로 찾습니다." />
      {failed ? <Note tone="warn">요리 사전 자료를 불러오지 못했습니다. 레시피와 기록은 그대로 쓸 수 있습니다. 새로고침하면 다시 시도합니다.</Note> : null}
      {!data && !failed ? <p className="muted">요리 사전을 불러오는 중입니다.</p> : null}
      {data ? (
        <>
          <div className={`grid gap-3 ${countries.length ? 'sm:grid-cols-[minmax(0,1fr)_9rem_14rem]' : 'sm:grid-cols-[minmax(0,1fr)_14rem]'}`}>
            <Field label="이름이나 재료">
              <input
                className="input"
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setPage(0);
                  if (only) setParams({});
                }}
                placeholder="예: 김치, 라멘, 토마토"
              />
            </Field>
            {countries.length ? (
              <label>
                <span className="label">나라</span>
                <select
                  className="input"
                  value={country}
                  onChange={(e) => {
                    setCountry(e.target.value);
                    setKind('');
                    setPage(0);
                    if (only) setParams({});
                  }}
                >
                  <option value="">전체</option>
                  {groups.map((g) =>
                    g.region ? (
                      <optgroup key={g.region} label={g.region}>
                        {g.names.map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </optgroup>
                    ) : (
                      g.names.map((c) => <option key={c}>{c}</option>)
                    ),
                  )}
                </select>
              </label>
            ) : null}
            <label>
              <span className="label">분류</span>
              <select
                className="input"
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value);
                  setPage(0);
                  if (only) setParams({});
                }}
              >
                <option value="">전체</option>
                {kinds.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
          </div>
          <p className="faint mt-3 flex items-center gap-2 text-xs">
            {data.dishes.length}개 중 {shown.length}개
            {only ? (
              <button type="button" className="btn btn-sm" onClick={() => setParams({})}>
                전체 보기
              </button>
            ) : null}
          </p>
          <ul className="mt-2 divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {shown.slice(current * PAGE, (current + 1) * PAGE).map((d) => {
              const { n, direct } = recipeLinks(d);
              const image = d.image && !broken.has(d.id) ? d.image : null;
              return (
                <li key={d.id} className="flex gap-3 py-3">
                  {image ? (
                    <a href={image.page} target="_blank" rel="noreferrer noopener" className="shrink-0">
                      <img
                        src={image.url}
                        alt={d.name}
                        width={88}
                        height={88}
                        loading="lazy"
                        decoding="async"
                        onError={() => setBroken((s) => new Set(s).add(d.id))}
                        className="h-22 w-22 rounded border border-[var(--border)] object-cover"
                      />
                    </a>
                  ) : null}
                  <div className="min-w-0 flex-1 text-sm">
                    <p>
                      <span className="font-medium">{d.name}</span>
                      {d.en && d.en !== d.name ? <span className="faint ml-2 text-xs">{d.en}</span> : null}
                    </p>
                    {d.desc ? <p className="mt-0.5 leading-6">{d.desc}</p> : d.descEn ? <p className="muted mt-0.5 leading-6">영어 설명: {d.descEn}</p> : null}
                    {d.kinds.length ? (
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {d.kinds.map((k) => (
                          <button
                            key={k}
                            type="button"
                            className="tag tag-stone"
                            aria-pressed={kind === k}
                            onClick={() => {
                              setKind(kind === k ? '' : k);
                              setPage(0);
                              if (only) setParams({});
                            }}
                          >
                            {k}
                          </button>
                        ))}
                      </div>
                    ) : null}
                    {d.countries?.length ? <p className="muted mt-1 text-xs">나라: {d.countries.join(', ')}</p> : null}
                    {d.materials.length ? <p className="muted mt-1 text-xs">재료: {d.materials.join(', ')}</p> : null}
                    <p className="link-row mt-1 flex flex-wrap gap-x-3 text-xs">
                      {n ? <Link className="link" to={`/?q=${encodeURIComponent(d.name)}`}>레시피 {n}개</Link> : null}
                      {direct.map((r) => (
                        <Link key={r.id} className="link" to={`/r/${r.id}`}>
                          {r.title} 레시피
                        </Link>
                      ))}
                      {d.wiki ? <TextLink to={d.wiki}>위키백과</TextLink> : null}
                      <TextLink to={`https://www.wikidata.org/wiki/${d.id}`}>위키데이터</TextLink>
                    </p>
                    {image ? (
                      <p className="faint mt-1 text-xs">
                        사진: {image.author}, <TextLink to={image.licenseUrl}>{image.license === 'CC BY-SA 2.0 kr' ? 'CC BY-SA 2.0 한국판' : image.license}</TextLink>, <TextLink to={image.page}>위키미디어 공용</TextLink>
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
          {shown.length === 0 ? <p className="muted mt-3 text-sm">조건에 맞는 항목이 없습니다.</p> : null}
          {pages > 1 ? (
            <div className="my-3 flex items-center justify-center gap-3">
              <button type="button" className="btn btn-sm" disabled={current === 0} onClick={() => setPage(current - 1)}>
                이전
              </button>
              <span className="text-sm">
                {current + 1} / {pages}
              </span>
              <button type="button" className="btn btn-sm" disabled={current === pages - 1} onClick={() => setPage(current + 1)}>
                다음
              </button>
            </div>
          ) : null}
          <details className="more mt-4">
            <summary>자료 출처</summary>
            <p className="faint mt-2 text-xs">
              이름, 설명, 분류, 재료: <TextLink to={data.source.url}>{data.source.name}</TextLink>, {data.source.license}, {data.source.fetchedAt} 기준. {data.source.rule}
            </p>
            <p className="faint text-xs">
              사진은 위키미디어 공용에서 파일마다 지은이와 이용 조건을 확인한 것만 씁니다. 위키백과 글은 옮기지 않고 주소만 연결합니다.
            </p>
            <p className="faint text-xs">위키데이터는 누구나 고칠 수 있는 자료라 설명이나 분류가 틀릴 수 있습니다. 한국어 설명이 없는 항목은 영어 설명을 그대로 보여 줍니다.</p>
            <p className="faint text-xs">나라는 위키데이터의 요리 분류와 원산지를 따르며 여러 나라에 걸친 음식은 나라가 둘 이상 붙습니다. 한국어 이름이 한글로 적힌 항목만 넣으므로 나라마다 빠진 음식이 있을 수 있습니다. 나라 고르기의 지역 묶음은 유엔 통계국 M49 지역 구분을 따릅니다.</p>
          </details>
        </>
      ) : null}
    </>
  );
}
