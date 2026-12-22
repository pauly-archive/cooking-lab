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

describe('NIH 레시피 한국어 번역', () => {
  it('54개 모두 번역을 쓰고 원문을 함께 보관합니다', async () => {
    const { PUBLIC_RECIPES } = await import('./publicRecipes');
    const nih = PUBLIC_RECIPES.filter((r) => r.id.startsWith('nih-'));
    expect(nih.length).toBe(54);
    for (const r of nih) {
      expect(r.translated).toBe(true);
      expect(r.originalSteps?.length).toBe(r.steps.length);
      expect(r.ingredients.every((i) => /[가-힣]/.test(i.name) && !!i.original)).toBe(true);
      expect(r.steps.every((s) => /[가-힣]/.test(s))).toBe(true);
    }
  });
  it('원본과 개수가 다르면 영문을 그대로 씁니다', async () => {
    const { translate } = await import('./publicRecipes');
    const r = { id: 'x', ingredients: [{ name: 'salt', amount: null, unit: '' }], steps: ['Mix.', 'Serve.'] };
    expect(translate(r, { x: { i: ['소금'], s: ['섞습니다.'] } })).toEqual({ ingredients: r.ingredients, steps: r.steps });
    expect(translate(r, { x: { i: ['소금'], s: ['섞습니다.', '냅니다.'] } }).steps).toEqual(['섞습니다.', '냅니다.']);
  });
});

describe('NIH 시간과 제공량 표기', () => {
  it('시간을 한국어로 바꾸고 제공량은 영문이 남지 않습니다', async () => {
    const { timeKo, PUBLIC_RECIPES } = await import('./publicRecipes');
    expect(timeKo('1 hour 30 minutes')).toBe('1시간 30분');
    expect(timeKo('about an hour')).toBe('about an hour');
    for (const r of PUBLIC_RECIPES.filter((x) => x.id.startsWith('nih-'))) {
      for (const v of [r.prepTime, r.cookTime, r.servingSize]) if (v) expect(v).not.toMatch(/[a-z]/i);
    }
  });
});

describe('첫 화면용 출처 정보', () => {
  it('자료 파일의 출처와 같습니다', async () => {
    const { DATA_SOURCES } = await import('./publicRecipes');
    for (const [a, b] of [[PUBLIC_SOURCE, DATA_SOURCES.mfds], [NIH_SOURCE, DATA_SOURCES.nih]] as const) {
      expect(a.name).toBe(b.name); expect(a.url).toBe(b.url); expect(a.license).toBe(b.license);
    }
  });
});
