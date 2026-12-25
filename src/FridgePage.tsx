import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BASIC_NAMES, findRecipes, ingredientNames, parseChips } from './fridge';
import { isPublicId, sourceShort } from './publicSources';
import type { Recipe } from './recipes';
import { Field, PageHeader } from './ui';

const PAGE = 12;

/**
 * 냉장고 재료로 레시피 찾기. 넣은 재료와 기본 양념 보기 여부는 주소의 ?have=양파,달걀&basic=1 에도 적습니다.
 * 레시피 화면에 다녀오거나 주소를 나눠도 그대로 열리고, 기록이나 동기화에는 넣지 않습니다.
 * 화면은 바로 바뀌어야 하므로 값은 이 화면의 상태에 두고 주소는 뒤따라 고칩니다.
 */
export function FridgePage({ recipes }: { recipes: Recipe[] }) {
  const [params, setParams] = useSearchParams();
  const [chips, setChips] = useState(() => parseChips(params.get('have')));
  const [basics, setBasics] = useState(() => params.get('basic') === '1');
  const [text, setText] = useState('');
  const [page, setPage] = useState(0);
  const names = useMemo(() => ingredientNames(recipes), [recipes]);
  const results = useMemo(() => findRecipes(recipes, chips, basics), [recipes, chips, basics]);

  useEffect(() => {
    const have = chips.join(',');
    if ((params.get('have') ?? '') === have && (params.get('basic') === '1') === basics) return;
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        if (have) p.set('have', have);
        else p.delete('have');
        if (basics) p.set('basic', '1');
        else p.delete('basic');
        return p;
      },
      { replace: true },
    );
  }, [chips, basics, params, setParams]);

  const update = (next: string[], nextBasics = basics) => {
    setPage(0);
    setChips(next);
    setBasics(nextBasics);
  };
  const add = (e: FormEvent) => {
    e.preventDefault();
    // 쉼표로 여러 재료를 한 번에 넣을 수 있습니다
    const words = text.split(',').map((w) => w.trim()).filter(Boolean);
    if (!words.length) return;
    update(parseChips([...chips, ...words].join(',')));
    setText('');
  };
  const pageCount = Math.max(1, Math.ceil(results.length / PAGE));
  const current = Math.min(page, pageCount - 1);

  return (
    <>
      <PageHeader title="냉장고 재료로 찾기" desc="가진 재료를 넣으면 공개 레시피와 내 레시피를 가진 재료가 많은 비율 순서로 보여 주고 빠진 재료를 알려 줍니다." />
      <form onSubmit={add} className="flex flex-wrap items-end gap-2" aria-label="가진 재료 넣기">
        <Field label="가진 재료" className="min-w-0 flex-1 basis-56">
          <input className="input" list="fridge-names" value={text} maxLength={60} placeholder="예: 달걀" autoComplete="off" onChange={(e) => setText(e.target.value)} />
        </Field>
        <datalist id="fridge-names">
          {names.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <button type="submit" className="btn" disabled={!text.trim()}>
          넣기
        </button>
      </form>
      <p className="faint mt-1 text-xs">레시피 재료 이름으로 자동 완성합니다. 쉼표로 나눠 여러 재료를 한 번에 넣을 수 있습니다.</p>
      {chips.length ? (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <ul className="flex flex-wrap gap-1.5" aria-label="넣은 재료">
            {chips.map((c) => (
              <li key={c}>
                <button type="button" className="chip gap-1.5" aria-label={`${c} 빼기`} onClick={() => update(chips.filter((x) => x !== c))}>
                  {c}
                  <span aria-hidden="true" className="faint">
                    ×
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => update([])}>
            모두 빼기
          </button>
        </div>
      ) : null}
      <div className="mt-3 text-sm">
        <label className="inline-flex items-center gap-2">
          <input type="checkbox" checked={basics} aria-describedby="fridge-basic-desc" onChange={(e) => update(chips, e.target.checked)} />
          기본 양념은 있다고 보기
        </label>
        <p id="fridge-basic-desc" className="faint text-xs">
          {BASIC_NAMES.join(', ')}와 이름만 다른 같은 양념을 가진 재료로 셉니다.
        </p>
      </div>
      <div role="status" aria-live="polite" className="faint mt-4 text-xs">
        {chips.length ? `넣은 재료가 들어간 레시피 ${results.length}개` : ''}
      </div>
      {!chips.length ? (
        <p className="muted mt-2 text-sm">가진 재료를 넣으면 그 재료가 들어간 레시피를 찾습니다.</p>
      ) : results.length === 0 ? (
        <p className="muted mt-2 text-sm">넣은 재료가 들어간 레시피가 없습니다. 재료 이름을 짧게 넣어 보세요.</p>
      ) : (
        <ul className="mt-2 divide-y divide-[var(--border)] border-y border-[var(--border)]">
          {results.slice(current * PAGE, (current + 1) * PAGE).map((m) => (
            <li key={m.recipe.id} className="py-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <Link to={`/r/${m.recipe.id}`} className="font-medium hover:underline">
                  {m.recipe.title}
                </Link>
                <span className="text-sm tabular-nums">
                  가진 재료 {m.have.length}/{m.total}
                </span>
              </div>
              <p className="faint text-xs">
                {isPublicId(m.recipe.id) ? sourceShort(m.recipe.id) : '내 레시피'}
                {m.basics.length ? `, 기본 양념 ${m.basics.length}가지 포함` : ''}
              </p>
              <p className="mt-0.5 text-sm">
                {m.missing.length ? (
                  <>
                    <span className="muted">빠진 재료 </span>
                    {m.missing.join(', ')}
                  </>
                ) : (
                  <span className="muted">빠진 재료가 없습니다.</span>
                )}
              </p>
            </li>
          ))}
        </ul>
      )}
      {pageCount > 1 ? (
        <div className="my-3 flex items-center justify-center gap-3">
          <button type="button" className="btn btn-sm" disabled={current === 0} onClick={() => setPage(current - 1)}>
            이전
          </button>
          <span className="text-sm">
            {current + 1} / {pageCount}
          </span>
          <button type="button" className="btn btn-sm" disabled={current === pageCount - 1} onClick={() => setPage(current + 1)}>
            다음
          </button>
        </div>
      ) : null}
      <p className="faint mt-3 text-xs">재료 이름에 넣은 말이 들어 있으면 가진 재료로 봅니다. 영문 원자료 재료는 확인한 한국어 검색어로도 찾습니다. 같은 이름의 재료가 두 번 나오면 하나로 셉니다.</p>
    </>
  );
}
