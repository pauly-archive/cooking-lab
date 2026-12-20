import { describe, expect, it } from 'vitest';
import { PUBLIC_RECIPES, PUBLIC_SOURCE } from './publicRecipes';
import { isRecipe } from './recipes';

describe('공개 레시피', () => {
  it('출처와 이용 조건이 붙어 있습니다', () => {
    expect(PUBLIC_SOURCE.name).toContain('식품의약품안전처');
    expect(PUBLIC_SOURCE.license).toContain('제한 없음');
  });
  it('모든 레시피가 앱의 자료 모양에 맞고 재료와 순서가 있습니다', () => {
    expect(PUBLIC_RECIPES.length).toBeGreaterThan(0);
    for (const r of PUBLIC_RECIPES) {
      expect(isRecipe(r)).toBe(true);
      expect(r.ingredients.length).toBeGreaterThan(0);
      expect(r.steps.length).toBeGreaterThan(0);
      expect(r.steps.every((s) => !/^\d+\./.test(s))).toBe(true);
      expect(r.id.startsWith('mfds-')).toBe(true);
    }
  });
});
