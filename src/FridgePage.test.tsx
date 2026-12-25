import { act, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { FridgePage } from './FridgePage';
import type { Recipe } from './recipes';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const recipe = (id: string, title: string, names: string[]): Recipe => ({ id, title, servings: 2, ingredients: names.map((name) => ({ name, amount: null, unit: '' })), steps: [], tags: [], memo: '', fav: false, createdAt: '2026-12-25' });
const list = [recipe('a', '양파 달걀 볶음', ['양파 1개', '달걀 2개', '소금 약간']), recipe('b', '양파 수프', ['양파 1개', '물 2컵'])];

let root: Root | null = null;
let el: HTMLDivElement;
const where = { search: '' };
function Where() {
  const { search } = useLocation();
  useEffect(() => { where.search = search; }, [search]);
  return null;
}
function show(url: string) {
  el = document.createElement('div');
  document.body.append(el);
  act(() => {
    root = createRoot(el);
    root.render(
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/fridge" element={<><FridgePage recipes={list} /><Where /></>} />
        </Routes>
      </MemoryRouter>,
    );
  });
}
const titles = () => [...el.querySelectorAll('a')].map((a) => a.textContent);

describe('냉장고 재료로 찾기 화면', () => {
  afterEach(() => { act(() => root?.unmount()); root = null; el.remove(); });

  it('주소의 재료로 결과를 보여 주고 칩을 빼거나 선택지를 바꾸면 주소도 고칩니다', () => {
    show('/fridge?have=양파&basic=1');
    expect(titles()).toEqual(['양파 수프', '양파 달걀 볶음']);
    expect(el.textContent).toContain('가진 재료 2/2');
    expect(el.textContent).toContain('빠진 재료가 없습니다.');
    const box = el.querySelector<HTMLInputElement>('input[type=checkbox]')!;
    act(() => box.click());
    expect(box.checked).toBe(false);
    expect(new URLSearchParams(where.search).get('basic')).toBeNull();
    expect(el.textContent).toContain('가진 재료 1/2');
    act(() => el.querySelector<HTMLButtonElement>('button[aria-label="양파 빼기"]')!.click());
    expect(titles()).toEqual([]);
    expect(new URLSearchParams(where.search).get('have')).toBeNull();
    expect(el.textContent).toContain('가진 재료를 넣으면 그 재료가 들어간 레시피를 찾습니다.');
  });
});
