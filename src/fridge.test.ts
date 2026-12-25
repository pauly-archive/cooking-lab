import { describe, expect, it } from 'vitest';
import { BASIC_NAMES, BASIC_SEASONINGS, findRecipes, ingredientKey, ingredientNames, isBasic, parseChips } from './fridge';
import { PUBLIC_RECIPES } from './publicRecipes';
import type { Ingredient, Recipe } from './recipes';

const ing = (name: string, original?: string): Ingredient => ({ name, amount: null, unit: '', ...(original ? { original } : {}) });
const recipe = (id: string, title: string, names: string[]): Recipe => ({ id, title, servings: 2, ingredients: names.map((n) => ing(n)), steps: [], tags: [], memo: '', fav: false, createdAt: '2026-12-25' });

describe('재료 이름 정리', () => {
  it('짧은 이름 규칙과 괄호 떼기에 더해 이름 끝의 양과 단위를 뗍니다', () => {
    expect(ingredientKey('마늘 2쪽')).toBe('마늘');
    expect(ingredientKey('생바질 1큰술')).toBe('생바질');
    expect(ingredientKey('중간 크기 토마토 1개')).toBe('중간 크기 토마토');
    expect(ingredientKey('표고버섯 갓 ½컵')).toBe('표고버섯 갓');
    expect(ingredientKey('사프란 8~10가닥')).toBe('사프란');
    expect(ingredientKey('양파 1/2개')).toBe('양파');
    expect(ingredientKey('두부(부침용)')).toBe('두부');
    expect(ingredientKey('소금 약간')).toBe('소금');
    expect(ingredientKey('  대파   흰 부분 ')).toBe('대파 흰 부분');
    // 숫자로 끝나지 않으면 그대로 둡니다
    expect(ingredientKey('6인치 나무 꼬치')).toBe('6인치 나무 꼬치');
    expect(ingredientKey('2')).toBe('2');
  });

  it('자동 완성 이름은 겹치지 않고 여러 레시피에 나오는 이름부터 둡니다', () => {
    const names = ingredientNames([recipe('a', 'A', ['양파 1개', '달걀 2개']), recipe('b', 'B', ['양파 ½개', '양파'])]);
    expect(names).toEqual(['양파', '달걀']);
    const pub = ingredientNames(PUBLIC_RECIPES);
    expect(new Set(pub).size).toBe(pub.length);
    expect(pub.every((n) => n && !/\s\d+(?:\.\d+)?\s*(?:개|큰술|작은술|컵|쪽|g)$/.test(n))).toBe(true);
  });
});

describe('기본 양념', () => {
  it('여섯 묶음이고 대표 이름은 소금, 후추, 물, 설탕, 간장, 식용유입니다', () => {
    expect(BASIC_NAMES).toEqual(['소금', '후추', '물', '설탕', '간장', '식용유']);
    const all = BASIC_SEASONINGS.flat();
    expect(new Set(all).size).toBe(all.length);
    expect(all.every((n) => ingredientKey(n) === n)).toBe(true);
  });

  it('이름이 글자 그대로 같을 때만 기본 양념으로 봅니다', () => {
    expect(isBasic('후춧가루')).toBe(true);
    expect(isBasic('저염 간장')).toBe(true);
    expect(isBasic('물엿')).toBe(false);
    expect(isBasic('콩나물')).toBe(false);
    expect(isBasic('참기름')).toBe(false);
    expect(isBasic('단맛 간장')).toBe(false);
  });
});

describe('냉장고 재료로 레시피 찾기', () => {
  const list = [
    recipe('a', '양파 달걀 볶음', ['양파 1개', '달걀 2개', '소금 약간']),
    recipe('b', '양파 수프', ['양파 1개', '양파 ½개', '물 2컵']),
    recipe('c', '소금물', ['소금', '물']),
    recipe('d', '달걀찜', ['달걀 3개', '물 1컵', '새우젓 1작은술']),
  ];

  it('가진 재료가 하나라도 들어간 레시피만 가진 재료 비율 순서로 보여 주고 빠진 재료를 알려 줍니다', () => {
    const r = findRecipes(list, ['양파'], false);
    expect(r.map((m) => m.recipe.id)).toEqual(['b', 'a']);
    expect(r[0]).toMatchObject({ have: ['양파'], missing: ['물'], total: 2 });
    expect(r[1]).toMatchObject({ have: ['양파'], missing: ['달걀', '소금'], total: 3 });
  });

  it('기본 양념은 있다고 보면 가진 재료로 세지만 기본 양념만 맞는 레시피는 넣지 않습니다', () => {
    const r = findRecipes(list, ['양파'], true);
    expect(r.map((m) => m.recipe.id)).toEqual(['b', 'a']);
    expect(r[0]).toMatchObject({ have: ['양파', '물'], basics: ['물'], missing: [], total: 2 });
    expect(r[1]).toMatchObject({ have: ['양파', '소금'], basics: ['소금'], missing: ['달걀'] });
    // 둘 다 2/3 이고 빠진 재료가 하나라서 이름 순서입니다
    expect(findRecipes(list, ['달걀'], true).map((m) => [m.recipe.id, m.missing])).toEqual([['d', ['새우젓']], ['a', ['양파']]]);
  });

  it('비율이 같으면 빠진 재료가 적은 것, 가진 재료가 많은 것, 이름 순서입니다', () => {
    // 셋 다 1/2 입니다. 빠진 재료가 하나인 둘을 이름 순서로 먼저 두고 둘인 것을 뒤에 둡니다
    const r = findRecipes([recipe('x', '나', ['양파', '달걀']), recipe('y', '가', ['양파', '달걀']), recipe('z', '다', ['양파', '달걀', '두부', '버섯'])], ['양파', '두부'], false);
    expect(r.map((m) => m.recipe.title)).toEqual(['가', '나', '다']);
    // 빠진 재료가 없으면 가진 재료가 많은 것이 먼저입니다
    const full = findRecipes([recipe('p', '가', ['양파']), recipe('q', '나', ['양파', '두부'])], ['양파', '두부'], false);
    expect(full.map((m) => m.recipe.id)).toEqual(['q', 'p']);
  });

  it('번역한 레시피의 영문 원문 재료도 기존 찾기 규칙으로 맞춥니다', () => {
    const r: Recipe = { ...recipe('nih-x', '닭고기 요리', []), ingredients: [ing('껍질 벗긴 닭가슴살', 'skinless chicken breast'), ing('소금', 'salt')] };
    expect(findRecipes([r], ['chicken'], false)[0]).toMatchObject({ have: ['껍질 벗긴 닭가슴살'], missing: ['소금'] });
  });

  it('재료를 넣지 않으면 아무것도 고르지 않고 주소의 재료는 겹치지 않게 읽습니다', () => {
    expect(findRecipes(list, [], true)).toEqual([]);
    expect(findRecipes(list, ['  '], true)).toEqual([]);
    expect(parseChips(' 양파, 달걀,,양파 ')).toEqual(['양파', '달걀']);
    expect(parseChips(null)).toEqual([]);
    expect(parseChips(Array.from({ length: 40 }, (_, i) => `재료${i}`).join(','))).toHaveLength(30);
  });

  it('공개 레시피에서도 순서가 비율 기준으로 지켜집니다', () => {
    const r = findRecipes(PUBLIC_RECIPES, ['달걀', '양파'], true);
    expect(r.length).toBeGreaterThan(0);
    for (let i = 1; i < r.length; i++) expect(r[i - 1].have.length / r[i - 1].total).toBeGreaterThanOrEqual(r[i].have.length / r[i].total);
    expect(r.every((m) => m.have.length + m.missing.length === m.total)).toBe(true);
  });
});
