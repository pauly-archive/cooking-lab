import { useState, type FormEvent, type SetStateAction } from 'react';
import { useSearchParams } from 'react-router-dom';
import { newId } from './store';
import { addItems, groupByRecipe, mergeByName, shareText, type ShoppingItem } from './shopping';
import { Field, Note, PageHeader, Section, Segmented, TextLink } from './ui';

/** recipe: 레시피별로 묶어 보기, name: 이름이 같은 재료를 합쳐 보기. 주소의 ?view=name 에 둡니다 */
type View = 'recipe' | 'name';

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
  /** 휴대폰 브라우저처럼 공유 창을 지원할 때만 공유 버튼을 보입니다 */
  const canShare = typeof navigator.share === 'function';
  const [params, setParams] = useSearchParams();
  const view: View = params.get('view') === 'name' ? 'name' : 'recipe';
  const setView = (v: View) => {
    setMessage('');
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (v === 'name') next.set('view', 'name');
        else next.delete('view');
        return next;
      },
      { replace: true },
    );
  };
  const groups = groupByRecipe(items);
  const merged = view === 'name' ? mergeByName(items) : [];
  const done = items.filter((x) => x.done).length;

  const toggle = (id: string) => setItems((list) => list.map((x) => (x.id === id ? { ...x, done: !x.done } : x)));
  const setDone = (ids: string[], value: boolean) => setItems((list) => list.map((x) => (ids.includes(x.id) ? { ...x, done: value } : x)));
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
  // 글 복사와 공유는 보기와 상관없이 아직 사지 않은 재료를 합친 같은 글을 씁니다
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareText(items, new Date()));
      setMessage('아직 사지 않은 재료를 합쳐서 복사했습니다.');
    } catch {
      setMessage('복사하지 못했습니다. 브라우저의 클립보드 권한을 확인해 주세요.');
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: '장보기 목록', text: shareText(items, new Date()) });
    } catch (e) {
      // 공유 창을 닫은 것은 문제가 아니라서 알리지 않습니다
      if (e instanceof DOMException && e.name === 'AbortError') return;
      setMessage('공유하지 못했습니다. 글 복사를 써 주세요.');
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
                글 복사
              </button>
              {canShare ? (
                <button type="button" className="btn" disabled={done === items.length} onClick={() => void share()}>
                  공유
                </button>
              ) : null}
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
      <div role="status" aria-live="polite">
        {message ? <Note>{message}</Note> : null}
      </div>
      {items.length === 0 ? (
        <p className="muted mt-4 text-sm">담은 재료가 없습니다. 레시피 화면의 재료 칸에서 장보기에 담기를 누르면 여기에 모입니다.</p>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
            <Segmented
              label="보기"
              size="sm"
              value={view}
              onChange={setView}
              options={[
                { value: 'recipe', label: '레시피별' },
                { value: 'name', label: '재료별' },
              ]}
            />
            <p className="faint text-xs">산 재료 {done}/{items.length}개</p>
          </div>
          {view === 'name' ? (
            <Section title="같은 재료 합쳐 보기">
              <p className="faint mb-2 text-xs">이름이 같은 재료를 한 줄로 모읍니다. 단위가 같은 양만 더하고 컵과 그램처럼 단위가 다르면 환산하지 않고 따로 적습니다. 지우기는 레시피별 보기에서 합니다.</p>
              <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
                {merged.map((m) => (
                  <li key={m.name} className="flex items-center gap-2 py-1.5 text-sm">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2">
                      <input
                        type="checkbox"
                        className="mt-1 shrink-0"
                        checked={m.done}
                        ref={(el) => {
                          if (el) el.indeterminate = m.bought > 0 && !m.done;
                        }}
                        onChange={() => setDone(m.ids, !m.done)}
                      />
                      <span className="min-w-0 flex-1">
                        <span className={m.done ? 'faint line-through' : undefined}>{m.name}</span>
                        <span className="faint block text-xs">
                          {m.sources.join(', ')}
                          {m.bought > 0 && !m.done ? `, 산 항목 ${m.bought}개는 양에서 뺐습니다` : ''}
                        </span>
                      </span>
                      <span className={m.done ? 'faint shrink-0 text-right line-through' : 'muted shrink-0 text-right'}>{m.amounts.join(', ')}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
          {view === 'recipe' && groups.map((g) => (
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
