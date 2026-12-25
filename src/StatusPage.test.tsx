import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatBytes, storageUsage, totalBytes } from './common';
import { StatusPage } from './StatusPage';
import { statusLog, STATUS_LOG_KEY } from './statusLog';
import { disconnect } from './sync';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let el: HTMLDivElement;
function show() {
  el = document.createElement('div');
  document.body.append(el);
  act(() => {
    root = createRoot(el);
    root.render(
      <MemoryRouter>
        <StatusPage />
      </MemoryRouter>,
    );
  });
  return el;
}
const button = (name: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === name);

describe('저장 상태 화면', () => {
  beforeEach(() => { disconnect(); localStorage.clear(); statusLog.clear(); });
  afterEach(() => { act(() => root?.unmount()); root = null; el.remove(); vi.restoreAllMocks(); });

  it('같은 주소의 앱별 사용량과 합계를 보여 주고 이 앱 줄을 표시합니다', () => {
    localStorage.setItem('cooking-lab:recipes', '[]');
    localStorage.setItem('art-lab:theme', 'dark');
    localStorage.setItem('music-lab-progress', '{"a":1}');
    show();
    const rows = [...el.querySelectorAll('tbody tr')].map((tr) => tr.textContent);
    expect(rows).toContain(`cooking-lab (이 앱)1${formatBytes(('cooking-lab:recipes'.length + 2) * 2)}`);
    expect(rows.some((r) => r?.startsWith('art-lab1'))).toBe(true);
    const total = totalBytes(storageUsage(localStorage));
    expect(el.querySelector('tfoot')?.textContent).toContain(formatBytes(total));
    expect(el.textContent).toContain('보통 주소마다 약 5 MiB 입니다');
    // 로그인하지 않았으면 지금 동기화 버튼이 없습니다
    expect(button('지금 동기화')).toBeUndefined();
    expect(el.textContent).toContain('로그인하지 않았습니다');
  });

  it('최근 문제를 새 것부터 보여 주고 비우기로 지웁니다', () => {
    statusLog.add('sync', '서버에 연결하지 못했습니다.', Date.now() - 120_000);
    statusLog.add('import', '다른 앱의 백업 파일입니다.');
    show();
    const items = [...el.querySelectorAll('li')].map((li) => li.textContent ?? '');
    expect(items[0]).toContain('가져오기다른 앱의 백업 파일입니다.');
    expect(items[1]).toContain('동기화서버에 연결하지 못했습니다.');
    act(() => button('비우기')?.click());
    expect(el.textContent).toContain('최근 문제가 없습니다.');
    expect(localStorage.getItem(STATUS_LOG_KEY)).toBeNull();
    expect(button('비우기')?.disabled).toBe(true);
  });

  it('저장 공간이 가득 차거나 읽을 수 없어도 화면이 열리고 문제는 메모리에 남깁니다', () => {
    localStorage.setItem('cooking-lab:recipes', '[]');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('가득 참', 'QuotaExceededError'); });
    statusLog.add('storage', '브라우저 저장 공간이 부족합니다.');
    vi.spyOn(Storage.prototype, 'key').mockImplementation(() => { throw new DOMException('막힘', 'SecurityError'); });
    show();
    expect(el.querySelector('h1')?.textContent).toBe('저장 상태');
    expect(el.textContent).toContain('저장 공간을 읽지 못했습니다');
    expect(el.textContent).toContain('브라우저 저장 공간이 부족합니다.');
    expect(button('기록 내보내기')).toBeDefined();
  });
});
