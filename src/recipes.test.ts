import { describe, expect, it } from 'vitest';
import { formatAmount, ingredientToLine, matchesIngredients, ingredientMatches, koreanIngredientKeywords, parseIngredientLine, scaleIngredients, toMl, type Recipe } from './recipes';

const r = (names: string[]): Recipe => ({
  id: 'x',
  title: '테스트',
  servings: 2,
  ingredients: names.map((name) => ({ name, amount: 1, unit: '개' })),
  steps: [],
  tags: [],
  memo: '',
  fav: false,
  createdAt: '2026-01-01',
});

describe('재료 한 줄 읽기', () => {
  it('이름, 양, 단위를 나눕니다', () => {
    expect(parseIngredientLine('양파 1 개')).toEqual({ name: '양파', amount: 1, unit: '개' });
    expect(parseIngredientLine('간장 2큰술')).toEqual({ name: '간장', amount: 2, unit: '큰술' });
    expect(parseIngredientLine('밀가루 1/2 컵')).toEqual({ name: '밀가루', amount: 0.5, unit: '컵' });
    expect(parseIngredientLine('설탕 1 1/2 큰술')).toEqual({ name: '설탕', amount: 1.5, unit: '큰술' });
  });
  it('양이 없으면 이름만 남깁니다', () => {
    expect(parseIngredientLine('소금 약간')).toEqual({ name: '소금 약간', amount: null, unit: '' });
    expect(parseIngredientLine('   ')).toBeNull();
  });
  it('다시 한 줄로 쓰면 같은 모양이 됩니다', () => {
    expect(ingredientToLine({ name: '양파', amount: 0.5, unit: '개' })).toBe('양파 0.5 개');
  });
});

describe('인분 맞추기', () => {
  it('양을 비율대로 곱하고 양이 없는 재료는 그대로 둡니다', () => {
    const out = scaleIngredients(
      [
        { name: '양파', amount: 1, unit: '개' },
        { name: '소금 약간', amount: null, unit: '' },
      ],
      2,
      3,
    );
    expect(out[0].amount).toBe(1.5);
    expect(out[1].amount).toBeNull();
    expect(formatAmount(1 / 3)).toBe('0.33');
  });
});

describe('재료로 찾기', () => {
  it('모든 낱말이 재료에 있어야 찾습니다', () => {
    expect(matchesIngredients(r(['양파', '달걀']), '달걀, 양파')).toBe(true);
    expect(matchesIngredients(r(['양파']), '양파 감자')).toBe(false);
    expect(matchesIngredients(r(['양파']), '')).toBe(true);
  });
});

describe('단위 환산', () => {
  it('FDA 영양표시 기준 값을 씁니다', () => {
    expect(toMl(1, 'tbsp')).toBe(15);
    expect(toMl(2, 'tsp')).toBe(10);
    expect(toMl(0.5, 'cup')).toBe(120);
  });
});


it('영어 원문 재료를 한국어로 검색하고 일부 일치를 수치로 구분합니다',()=>{
  const recipe=r(['boneless chicken breast','fresh garlic','green bell pepper']);
  expect(matchesIngredients(recipe,'닭가슴살, 마늘')).toBe(true);
  expect(matchesIngredients(recipe,'마늘, 감자')).toBe(false);
  expect(ingredientMatches(recipe,'마늘, 감자')).toEqual({matched:1,total:2});
  expect(koreanIngredientKeywords('fresh salmon')).toContain('연어');
});

describe('영문 원자료 표시 도우미', () => {
  it('단위와 온도와 짧은 이름을 바꿉니다', async () => {
    const { unitLabel, withCelsius, shortName, matchesIngredient } = await import('./recipes');
    expect(unitLabel('C')).toBe('컵'); expect(unitLabel('Tbsp')).toBe('큰술'); expect(unitLabel('tsp')).toBe('작은술'); expect(unitLabel('개')).toBe('개');
    expect(withCelsius('오븐을 350 °F로 예열합니다.')).toBe('오븐을 350 °F, 약 177 °C로 예열합니다.');
    expect(withCelsius('최소 165 °F가')).toBe('최소 165 °F, 약 74 °C가');
    expect(shortName('양파, 다진 것')).toBe('양파');
    expect(matchesIngredient({ name: '닭가슴살, 채 썬 것', amount: 1, unit: '', original: 'chicken breast' }, 'chicken')).toBe(true);
    expect(matchesIngredient({ name: '닭가슴살, 채 썬 것', amount: 1, unit: '', original: 'chicken breast' }, '닭고기')).toBe(true);
  });
});

describe('위키북스 레시피용 양 표기', () => {
  it('화씨 범위에도 섭씨 어림값을 붙입니다', async () => {
    const { withCelsius } = await import('./recipes');
    expect(withCelsius('그릴을 225–300 °F로 예열합니다.')).toBe('그릴을 225–300 °F, 약 107–149 °C로 예열합니다.');
    expect(withCelsius('Bake at 350°F.')).toBe('Bake at 350 °F, 약 177 °C.');
  });
  it('번역에 적은 양 글을 숫자와 단위로 나누고 범위는 나누지 않습니다', async () => {
    const { parseQuantity } = await import('./recipes');
    expect(parseQuantity('1/4작은술')).toEqual({ amount: 0.25, unit: '작은술' });
    expect(parseQuantity('1 1/2큰술')).toEqual({ amount: 1.5, unit: '큰술' });
    expect(parseQuantity('180 g')).toEqual({ amount: 180, unit: 'g' });
    expect(parseQuantity('1~2꼬집')).toBeNull();
    expect(parseQuantity('1파운드, 450 g')).toBeNull();
    expect(parseQuantity('')).toBeNull();
  });
  it('재료 양은 자주 쓰는 분수로 보여 줍니다', async () => {
    const { formatQuantity } = await import('./recipes');
    expect(formatQuantity(0.25)).toBe('1/4');
    expect(formatQuantity(1.5)).toBe('1 1/2');
    expect(formatQuantity(2 / 3)).toBe('2/3');
    expect(formatQuantity(0.375)).toBe('3/8');
    expect(formatQuantity(3)).toBe('3');
    expect(formatQuantity(0.17)).toBe('0.17');
  });
  it('양이 글로만 있는 재료는 고치기 화면에서 양 글을 이어 붙입니다', () => {
    expect(ingredientToLine({ name: '소금', amount: null, unit: '', note: '1~2꼬집' })).toBe('소금 1~2꼬집');
  });
  it('공개 레시피를 복사한 자료의 새 칸도 모양을 검사합니다', async () => {
    const { isRecipe } = await import('./recipes');
    const base = { ...r(['쌀']), servings: 0, notes: ['참고'], historyUrl: 'https://en.wikibooks.org/w/index.php?title=X&action=history', totalTime: '30분' };
    expect(isRecipe(base)).toBe(true);
    expect(isRecipe({ ...base, notes: [1] })).toBe(false);
    expect(isRecipe({ ...base, historyUrl: 'http://example.com' })).toBe(false);
    expect(isRecipe({ ...base, translated: 'yes' })).toBe(false);
  });
});
