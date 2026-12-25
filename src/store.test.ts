import { beforeEach, describe, expect, it } from 'vitest';
import { isArrayOf, isStr, load, save } from './store';

describe('저장 도구', () => {
  beforeEach(() => localStorage.clear());
  it('저장한 값을 다시 읽고, 모양이 틀리면 기본값을 돌려줍니다', () => {
    save('list', ['a', 'b']);
    expect(load('list', [], isArrayOf(isStr))).toEqual(['a', 'b']);
    save('list', [1, 2]);
    expect(load('list', ['x'], isArrayOf(isStr))).toEqual(['x']);
  });
});
