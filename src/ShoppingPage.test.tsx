import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ShoppingItem } from './shopping';
import { ShoppingPage } from './ShoppingPage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const items: ShoppingItem[] = [
  { id: '1', name: '양파', amount: '1 개', recipeId: 'r1', recipeTitle: '두부조림', done: false, addedAt: '2026-12-25' },
  { id: '2', name: '양파', amount: '1 개', recipeId: 'r2', recipeTitle: '카레', done: false, addedAt: '2026-12-25' },
  { id: '3', name: '간장', amount: '3 큰술', recipeId: 'r1', recipeTitle: '두부조림', done: true, addedAt: '2026-12-25' },
];
let root: Root | null = null;
let el: HTMLDivElement;
function show() {
  el = document.createElement('div');
  document.body.append(el);
  act(() => {
    root = createRoot(el);
    root.render(
      <MemoryRouter>
        <ShoppingPage items={items} setItems={() => {}} recipeIds={new Set(['r1', 'r2'])} />
      </MemoryRouter>,
    );
  });
}
const button = (name: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === name);
const flush = () => act(async () => { await Promise.resolve(); });

describe('장보기 글 복사와 공유', () => {
  afterEach(() => {
    act(() => root?.unmount());
    root = null;
    el.remove();
    vi.useRealTimers();
    Reflect.deleteProperty(navigator, 'share');
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('공유 창을 지원하지 않으면 글 복사만 보이고 합친 글을 복사합니다', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 25, 8, 0));
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    show();
    expect(button('공유')).toBeUndefined();
    act(() => button('글 복사')!.click());
    await flush();
    expect(writeText).toHaveBeenCalledWith('장보기 목록\n2026-12-25\n\n- 양파 2 개');
    expect(el.querySelector('[role=status]')?.textContent).toBe('아직 사지 않은 재료를 합쳐서 복사했습니다.');
  });

  it('공유 창을 지원하면 같은 글로 공유하고 닫아도 알림을 띄우지 않습니다', async () => {
    const share = vi.fn(async () => { throw new DOMException('닫음', 'AbortError'); });
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    show();
    act(() => button('공유')!.click());
    await flush();
    expect(share).toHaveBeenCalledWith({ title: '장보기 목록', text: expect.stringMatching(/^장보기 목록\n\d{4}-\d{2}-\d{2}\n\n- 양파 2 개$/) });
    expect(el.querySelector('[role=status]')?.textContent).toBe('');
    share.mockRejectedValueOnce(new Error('막힘'));
    act(() => button('공유')!.click());
    await flush();
    expect(el.querySelector('[role=status]')?.textContent).toBe('공유하지 못했습니다. 글 복사를 써 주세요.');
  });
});
