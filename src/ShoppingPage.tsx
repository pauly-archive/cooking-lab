import { useState, type FormEvent, type SetStateAction } from 'react';
import { newId } from './store';
import { addItems, groupByRecipe, shoppingText, type ShoppingItem } from './shopping';
import { Field, Note, PageHeader, Section, TextLink } from './ui';

const today = () => new Date().toISOString().slice(0, 10);

/** 레시피 화면에서 담은 재료와 직접 적은 재료를 모아 산 것을 체크합니다 */
export function ShoppingPage({
  items,
  setItems,
  recipeIds,
}: {
  items: ShoppingItem[];
  setItems: (next: SetStateAction<ShoppingItem[]>) => void;
  /** 지금 열 수 있는 레시피. 지운 레시피에는 링크를 걸지 않습니다 */
  recipeIds: Set<string>;
}) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState('');
  const groups = groupByRecipe(items);
  const done = items.filter((x) => x.done).length;

  const toggle = (id: string) => setItems((list) => list.map((x) => (x.id === id ? { ...x, done: !x.done } : x)));
  const removeOne = (id: string) => setItems((list) => list.filter((x) => x.id !== id));
  const add = (e: FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    const next = addItems(items, [{ name: n, amount: amount.trim(), done: false, addedAt: today() }], newId);
    setItems(next.list);
    setMessage(next.added ? '' : '이미 목록에 있는 재료입니다.');
    setName('');
    setAmount('');
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shoppingText(items));
      setMessage('아직 사지 않은 재료를 복사했습니다.');
    } catch {
      setMessage('복사하지 못했습니다. 브라우저의 클립보드 권한을 확인해 주세요.');
    }
  };

  return (
    <>
      <PageHeader
        title="장보기"
        desc="레시피 화면에서 담은 재료를 모아 봅니다. 산 재료는 체크하고 다 산 뒤에는 지웁니다."
        actions={
          items.length ? (
            <>
              <button type="button" className="btn" disabled={done === items.length} onClick={() => void copy()}>
                목록 복사
              </button>
              <button type="button" className="btn" disabled={!done} onClick={() => setItems((list) => list.filter((x) => !x.done))}>
                산 것 지우기
              </button>
              <button type="button" className="btn" onClick={() => { if (confirm('장보기 목록을 모두 지울까요?')) setItems([]); }}>
                모두 지우기
              </button>
            </>
          ) : null
        }
      />
      <form onSubmit={add} className="flex flex-wrap items-end gap-2" aria-label="재료 직접 추가">
        <Field label="재료">
          <input className="input !w-48" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="양">
          <input className="input !w-32" value={amount} maxLength={40} placeholder="예: 2개" onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <button type="submit" className="btn" disabled={!name.trim()}>
          추가
        </button>
      </form>
      {message ? <Note>{message}</Note> : null}
      {items.length === 0 ? (
        <p className="muted mt-4 text-sm">담은 재료가 없습니다. 레시피 화면의 재료 칸에서 장보기에 담기를 누르면 여기에 모입니다.</p>
      ) : (
        <>
          <p className="faint mt-4 text-xs">산 재료 {done}/{items.length}개</p>
          {groups.map((g) => (
            <Section key={g.key} title={g.title} aside={g.recipeId && recipeIds.has(g.recipeId) ? <TextLink to={`/r/${g.recipeId}`}>레시피 보기</TextLink> : undefined}>
              <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
                {g.items.map((x) => (
                  <li key={x.id} className="flex items-center gap-2 py-1.5 text-sm">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2">
                      <input type="checkbox" className="mt-1 shrink-0" checked={x.done} onChange={() => toggle(x.id)} />
                      <span className={x.done ? 'faint min-w-0 flex-1 line-through' : 'min-w-0 flex-1'}>{x.name}</span>
                      <span className="muted shrink-0 text-right">{x.amount}</span>
                    </label>
                    <button type="button" className="btn btn-sm" aria-label={`${x.name} 지우기`} onClick={() => removeOne(x.id)}>
                      지우기
                    </button>
                  </li>
                ))}
              </ul>
            </Section>
          ))}
        </>
      )}
    </>
  );
}
