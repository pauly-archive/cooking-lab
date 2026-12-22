/**
 * 요리 사전
 *
 * 위키데이터의 한식 항목을 이름, 설명, 분류, 재료로 찾습니다. 자료는 scripts/fetch-wikidata-dishes.mjs 가 만든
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
  wiki?: string;
  image?: DishImage;
}
export interface DishData {
  source: { name: string; url: string; license: string; fetchedAt: string; rule: string };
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
  (x.wiki === undefined || https(x.wiki)) &&
  (x.image === undefined || isImage(x.image));
export const isDishData = (x: unknown): x is DishData =>
  isObj(x) && isObj(x.source) && isStr(x.source.fetchedAt) && isStr(x.source.license) && isArrayOf(isDish)(x.dishes);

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
  const kinds = useMemo(() => (data ? commonKinds(data.dishes) : []), [data]);
  const shown = useMemo(
    () => (data ? data.dishes.filter((d) => (only ? d.id === only : dishMatches(d, text) && (!kind || d.kinds.includes(kind)))) : []),
    [data, text, kind, only],
  );
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const current = Math.min(page, pages - 1);
  const recipeCount = (name: string) => recipes.filter((r) => matchesText(r, name)).length;

  return (
    <>
      <PageHeader title="요리 사전" desc="위키데이터에 있는 한식 항목을 이름, 설명, 분류, 재료로 찾습니다." />
      {failed ? <Note tone="warn">요리 사전 자료를 불러오지 못했습니다. 레시피와 기록은 그대로 쓸 수 있습니다. 새로고침하면 다시 시도합니다.</Note> : null}
      {!data && !failed ? <p className="muted">요리 사전을 불러오는 중입니다.</p> : null}
      {data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
            <Field label="이름이나 재료">
              <input
                className="input"
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setPage(0);
                  if (only) setParams({});
                }}
                placeholder="예: 김치, 떡, 고추장"
              />
            </Field>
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
              const n = recipeCount(d.name);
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
                    {d.materials.length ? <p className="muted mt-1 text-xs">재료: {d.materials.join(', ')}</p> : null}
                    <p className="mt-1 flex flex-wrap gap-x-3 text-xs">
                      {n ? <Link className="link" to={`/?q=${encodeURIComponent(d.name)}`}>레시피 {n}개</Link> : null}
                      {d.wiki ? <TextLink to={d.wiki}>위키백과</TextLink> : null}
                      <TextLink to={`https://www.wikidata.org/wiki/${d.id}`}>위키데이터</TextLink>
                    </p>
                    {image ? (
                      <p className="faint mt-1 text-xs">
                        사진: {image.author}, <TextLink to={image.licenseUrl}>{image.license}</TextLink>, <TextLink to={image.page}>위키미디어 공용</TextLink>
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
          </details>
        </>
      ) : null}
    </>
  );
}
