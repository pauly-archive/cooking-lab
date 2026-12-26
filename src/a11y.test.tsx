import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { Layout } from './Layout';
import { PageHeader, Segmented, SITE_TITLE } from './ui';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let el: HTMLDivElement;
function show(node: React.ReactNode) {
  el = document.createElement('div');
  document.body.append(el);
  act(() => {
    root = createRoot(el);
    root.render(<MemoryRouter>{node}</MemoryRouter>);
  });
}
const key = (target: Element, k: string) => act(() => { target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); });

function Units() {
  const [v, setV] = useState('b');
  return <Segmented label="단위" value={v} onChange={setV} options={[{ value: 'a', label: '가' }, { value: 'b', label: '나' }, { value: 'x', label: '못 고름', disabled: true }, { value: 'c', label: '다' }]} />;
}

describe('접근성 공통 부분', () => {
  afterEach(() => { act(() => root?.unmount()); root = null; el.remove(); });

  it('라디오 묶음은 이름이 있고 Tab 은 고른 버튼에만 멈추며 화살표와 Home, End 로 고릅니다', () => {
    show(<Units />);
    const group = el.querySelector('[role=radiogroup]')!;
    expect(group.getAttribute('aria-label')).toBe('단위');
    const radios = () => [...el.querySelectorAll<HTMLButtonElement>('[role=radio]')];
    expect(radios().map((b) => b.tabIndex)).toEqual([-1, 0, -1, -1]);
    expect(radios().some((b) => b.hasAttribute('aria-pressed'))).toBe(false);
    radios()[1].focus();
    key(document.activeElement!, 'ArrowRight');
    // 고를 수 없는 버튼은 건너뜁니다
    expect(document.activeElement?.textContent).toBe('다');
    expect(radios()[3].getAttribute('aria-checked')).toBe('true');
    key(document.activeElement!, 'ArrowRight');
    expect(document.activeElement?.textContent).toBe('가');
    key(document.activeElement!, 'End');
    expect(document.activeElement?.textContent).toBe('다');
    key(document.activeElement!, 'Home');
    expect(document.activeElement?.textContent).toBe('가');
    expect(radios().map((b) => b.tabIndex)).toEqual([0, -1, -1, -1]);
  });

  it('첫 초점은 본문으로 건너뛰기 링크이고 누르면 main 으로 초점을 옮깁니다', () => {
    show(<Layout title="Cooking Lab" nav={[{ to: '/', label: '레시피' }]}><PageHeader title="시험 화면" /></Layout>);
    const first = el.querySelector<HTMLElement>('a, button, input, select, [tabindex]:not([tabindex="-1"])')!;
    expect(first.textContent).toBe('본문으로 건너뛰기');
    expect(first.getAttribute('href')).toBe('#main');
    act(() => first.click());
    expect(document.activeElement?.id).toBe('main');
    expect(el.querySelectorAll('h1')).toHaveLength(1);
    expect(['header', 'nav', 'main', 'footer'].every((t) => el.querySelector(t))).toBe(true);
    expect(document.title).toBe(`시험 화면 - ${SITE_TITLE}`);
  });

  it('모바일 메뉴는 Esc 로 닫고 초점을 메뉴 버튼으로 돌려놓습니다', () => {
    show(<Layout title="Cooking Lab" nav={[{ to: '/', label: '레시피' }, { to: '/log', label: '요리 기록' }]}><p>본문</p></Layout>);
    const button = [...el.querySelectorAll('button')].find((b) => b.textContent === '메뉴')!;
    act(() => button.click());
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(button.getAttribute('aria-controls')).toBe('mobile-nav');
    el.querySelector<HTMLAnchorElement>('#mobile-nav a')!.focus();
    key(document.activeElement!, 'Escape');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(el.querySelector('#mobile-nav')).toBeNull();
    expect(document.activeElement).toBe(button);
  });
});
