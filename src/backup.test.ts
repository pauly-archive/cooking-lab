import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyBackup, conflictBackup, conflictFile, exportFile, importQuestion, preserve, readBackup } from './backup';
import { BACKUP_FORMAT, backupText, makeBackup } from './common';
import type { Recipe } from './recipes';
import { APP, PREFIX, records, save, selectOwner } from './store';

const recipe = (id: string, title = id): Recipe => ({ id, title, servings: 2, ingredients: [{ name: '양파', amount: 1, unit: '개' }], steps: ['볶습니다'], tags: [], memo: '', fav: false, createdAt: '2026-12-25' });
const read = (text: string) => {
  const r = readBackup(text);
  if (!r.ok) throw new Error(r.error);
  return r.plan;
};

describe('기록 파일', () => {
  beforeEach(() => { selectOwner(null); localStorage.clear(); });
  afterEach(() => { vi.restoreAllMocks(); });

  it('공통 형식으로 내보내고 다시 불러오면 기록이 그대로입니다', () => {
    save('recipes', [recipe('a')]); save('fav-public', ['nih-1']); save('theme', 'dark');
    const file = exportFile(new Date('2026-12-25T03:00:00Z'));
    expect(file.name).toBe('cooking-lab-backup-2026-12-25.json');
    const json = JSON.parse(file.text);
    expect(json).toMatchObject({ format: BACKUP_FORMAT, version: 1, app: APP, kind: 'export', exportedAt: '2026-12-25T03:00:00.000Z' });
    // 동기화가 올리는 기록과 같고 테마 같은 이 브라우저 전용 값은 넣지 않습니다
    expect(json.data).toEqual(records());
    expect(json.data).not.toHaveProperty('theme');
    localStorage.clear();
    const plan = read(file.text);
    expect(plan.legacy).toBe(false);
    applyBackup(plan);
    expect(records()).toEqual({ recipes: [recipe('a')], 'fav-public': ['nih-1'] });
  });

  it('다른 앱 파일, 다른 버전, 깨진 JSON, 기록이 없는 파일은 이유와 함께 거절합니다', () => {
    const other = readBackup(backupText(makeBackup('art-lab', { saved: [] })));
    expect(other).toEqual({ ok: false, error: '다른 앱의 백업 파일입니다. (art-lab)' });
    expect(readBackup(JSON.stringify({ ...makeBackup(APP, {}), version: 2 }))).toMatchObject({ ok: false, error: expect.stringContaining('버전') });
    expect(readBackup('{ 깨진')).toEqual({ ok: false, error: 'JSON 파일이 아닙니다.' });
    expect(readBackup(JSON.stringify({ app: 'music-lab', data: { a: 1 } }))).toEqual({ ok: false, error: '이 앱의 백업 파일이 아닙니다.' });
    expect(readBackup(backupText(makeBackup(APP, {})))).toEqual({ ok: false, error: '파일에 불러올 기록이 없습니다.' });
  });

  it('예전 내보내기 파일과 예전 충돌 백업도 읽습니다', () => {
    const old = JSON.stringify({ app: APP, exportedAt: '2026-12-20T00:00:00.000Z', data: { logs: [{ id: 'l1', recipeId: 'a', date: '2026-12-20', rating: 4, note: '' }] } }, null, 2);
    const plan = read(old);
    expect(plan.legacy).toBe(true);
    expect(plan.exportedAt).toBe('2026-12-20T00:00:00.000Z');
    expect(plan.data).toEqual({ logs: [{ id: 'l1', recipeId: 'a', date: '2026-12-20', rating: 4, note: '' }] });
  });

  it('__proto__ 같은 키와 접두사가 섞인 키와 이 앱이 쓰지 않는 키를 거르고 모양이 틀린 항목만 버립니다', () => {
    const text = `{"format":"pauly-archive-backup","version":1,"app":"cooking-lab","kind":"export","exportedAt":"2026-12-25T00:00:00.000Z","data":{"__proto__":{"polluted":1},"constructor":[1],"account:x:recipes":[],"theme":"dark","recipes":[${JSON.stringify(recipe('ok'))},{"id":"bad"}],"fav-public":["a",3]}}`;
    const plan = read(text);
    expect(Object.keys(plan.data).sort()).toEqual(['fav-public', 'recipes']);
    expect(plan.data.recipes).toEqual([recipe('ok')]);
    expect(plan.data['fav-public']).toEqual(['a']);
    // 버린 것: 레시피 1개, 즐겨찾기 1개, 이 앱이 쓰지 않는 theme 키 1개
    expect(plan.dropped).toBe(3);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(importQuestion(plan, false)).toContain('항목 3개는 불러오지 않습니다');
  });

  it('불러오기 전에 지금 기록을 충돌 사본으로 남기고 같은 키만 파일 내용으로 바꿉니다', () => {
    save('recipes', [recipe('mine')]); save('shopping', [{ id: 's1', name: '파', amount: '', done: false, addedAt: '2026-12-25' }]);
    const before = records();
    const plan = read(backupText(makeBackup(APP, { recipes: [recipe('file')] })));
    expect(importQuestion(plan)).toContain('충돌 사본');
    expect(applyBackup(plan)).toBe(true);
    expect(records()).toEqual({ ...before, recipes: [recipe('file')] });
    const copy = JSON.parse(conflictBackup() ?? '');
    expect(copy).toMatchObject({ format: BACKUP_FORMAT, app: APP, kind: 'conflict-backup', data: before });
    const file = conflictFile();
    expect(file?.name).toMatch(/^cooking-lab-conflict-backup-\d{4}-\d{2}-\d{2}\.json$/);
    expect(JSON.parse(file?.text ?? '')).toMatchObject({ kind: 'conflict-backup', data: before });
  });

  it('지금 기록이 비어 있으면 이전 충돌 사본을 그대로 둡니다', () => {
    preserve({ recipes: [recipe('older')] });
    const older = conflictBackup();
    expect(applyBackup(read(backupText(makeBackup(APP, { recipes: [recipe('file')] }))))).toBe(false);
    expect(conflictBackup()).toBe(older);
  });

  it('예전 형식으로 남은 충돌 사본은 공통 형식 파일로 바꿔 내려받습니다', () => {
    localStorage.setItem(PREFIX + 'conflict-backup', JSON.stringify({ app: APP, exportedAt: '2026-12-21T09:00:00.000Z', data: { recipes: [recipe('x')] } }));
    const file = conflictFile();
    expect(file?.name).toBe('cooking-lab-conflict-backup-2026-12-21.json');
    expect(JSON.parse(file?.text ?? '')).toEqual({ format: BACKUP_FORMAT, version: 1, app: APP, kind: 'conflict-backup', exportedAt: '2026-12-21T09:00:00.000Z', data: { recipes: [recipe('x')] } });
  });

  it('충돌 사본과 내보내기는 지금 보고 있는 저장 공간만 다룹니다', () => {
    save('recipes', [recipe('guest')]);
    selectOwner('a'); save('recipes', [recipe('a')]);
    expect(JSON.parse(exportFile().text).data).toEqual({ recipes: [recipe('a')] });
    applyBackup(read(backupText(makeBackup(APP, { recipes: [recipe('file')] }))));
    expect(localStorage.getItem(PREFIX + 'account:a:conflict-backup')).toContain('"a"');
    expect(localStorage.getItem(PREFIX + 'conflict-backup')).toBeNull();
    selectOwner(null);
    expect(records()).toEqual({ recipes: [recipe('guest')] });
  });

  it('저장 공간이 가득 차 사본을 남기지 못하면 기록을 바꾸지 않습니다', () => {
    save('recipes', [recipe('mine')]);
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
      if (k.endsWith('conflict-backup')) throw new DOMException('가득 참', 'QuotaExceededError');
      setItem.call(this, k, v);
    });
    expect(() => applyBackup(read(backupText(makeBackup(APP, { recipes: [recipe('file')] }))))).toThrow();
    expect(records()).toEqual({ recipes: [recipe('mine')] });
  });
});
