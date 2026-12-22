import { describe, expect, it } from 'vitest';
import { PUBLIC_RECIPES, PUBLIC_SOURCE, NIH_SOURCE, isPublicId } from './publicRecipes';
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
      if(r.id.startsWith('mfds-')) expect(r.steps.every((s) => !/^\d+\./.test(s))).toBe(true);
      expect(isPublicId(r.id)).toBe(true);
    }
  });
});


it('NIH 레시피의 수량, 원본 출처, 고유 ID와 한국어 제목을 검증합니다', () => {
  const international=PUBLIC_RECIPES.filter(r=>r.id.startsWith('nih-'));
  expect(international).toHaveLength(54);
  expect(new Set(PUBLIC_RECIPES.map(r=>r.id)).size).toBe(PUBLIC_RECIPES.length);
  expect(NIH_SOURCE.license).toBe('Public domain');
  for(const r of international){
    expect(r.originalTitle).toBeTruthy();
    expect(r.title).toMatch(/[가-힣]/);
    expect(r.sourceUrl).toMatch(/^https:\/\/www\.nhlbi\.nih\.gov\//);
    expect(r.sourceBook).toBeTruthy();
    expect(r.attribution).toBeTruthy();
    expect(r.servings).toBeGreaterThan(0);
    expect(r.ingredients.every(i=>i.name.trim()&&(i.amount===null||i.amount>0))).toBe(true);
  }
  const lumpia=international.find(r=>r.title.includes('룸피아'))!;
  expect(lumpia.ingredients.some(i=>i.group==='For filling')).toBe(true);
  expect(lumpia.ingredients.every(i=>!/^For .+:$/i.test(i.name))).toBe(true);
});
