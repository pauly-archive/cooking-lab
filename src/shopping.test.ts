import { describe, expect, it } from 'vitest';
import { addItems, amountText, groupByRecipe, isShoppingItem, itemsFromRecipe, shoppingText, type ShoppingItem } from './shopping';
import { scaleIngredients, type Ingredient } from './recipes';

const ingredients: Ingredient[] = [
  { name: '양파', amount: 1, unit: '개' },
  { name: '간장', amount: 1.5, unit: 'tbsp' },
  { name: '소금 약간', amount: null, unit: '' },
  { name: '두부', amount: null, unit: '', note: '3/4모' },
];
const recipe = { id: 'r1', title: '두부조림' };
let n = 0;
const makeId = () => `id${++n}`;

describe('장보기 항목 만들기', () => {
  it('레시피 화면과 같은 양 글자를 씁니다', () => {
    expect(amountText(ingredients[0])).toBe('1 개');
    expect(amountText(ingredients[1])).toBe('1 1/2 큰술');
    expect(amountText(ingredients[2])).toBe('');
    expect(amountText(ingredients[3])).toBe('3/4모');
  });

  it('인분을 바꾼 양을 그대로 담고 준비한 재료는 뺍니다', () => {
    const scaled = scaleIngredients(ingredients, 2, 4);
    const items = itemsFromRecipe(recipe, scaled, [2], '2026-12-23');
    expect(items.map((x) => [x.name, x.amount])).toEqual([
      ['양파', '2 개'],
      ['간장', '3 큰술'],
      ['두부', '3/4모'],
    ]);
    expect(items.every((x) => x.recipeId === 'r1' && x.recipeTitle === '두부조림' && !x.done && x.addedAt === '2026-12-23')).toBe(true);
  });
});

describe('장보기 목록에 더하기', () => {
  it('아직 사지 않은 같은 항목은 다시 넣지 않습니다', () => {
    const items = itemsFromRecipe(recipe, ingredients, [], '2026-12-23');
    const first = addItems([], items, makeId);
    expect(first.added).toBe(4);
    const again = addItems(first.list, items, makeId);
    expect(again.added).toBe(0);
    expect(again.list).toHaveLength(4);
  });

  it('이미 산 항목과 같은 재료는 새로 넣습니다', () => {
    const items = itemsFromRecipe(recipe, ingredients.slice(0, 1), [], '2026-12-23');
    const bought = addItems([], items, makeId).list.map((x) => ({ ...x, done: true }));
    const next = addItems(bought, items, makeId);
    expect(next.added).toBe(1);
    expect(next.list.filter((x) => x.name === '양파')).toHaveLength(2);
  });

  it('양이 다르거나 다른 레시피의 재료는 따로 둡니다', () => {
    const a = itemsFromRecipe(recipe, ingredients.slice(0, 1), [], '2026-12-23');
    const b = itemsFromRecipe({ id: 'r2', title: '양파볶음' }, ingredients.slice(0, 1), [], '2026-12-23');
    const c = itemsFromRecipe(recipe, scaleIngredients(ingredients.slice(0, 1), 1, 2), [], '2026-12-23');
    expect(addItems([], [...a, ...b, ...c], makeId).added).toBe(3);
  });
});

describe('보여 주기와 복사', () => {
  const list: ShoppingItem[] = [
    { id: '1', name: '대파', amount: '1 대', done: false, addedAt: '2026-12-23' },
    { id: '2', name: '양파', amount: '2 개', recipeId: 'r1', recipeTitle: '두부조림', done: false, addedAt: '2026-12-23' },
    { id: '3', name: '간장', amount: '3 큰술', recipeId: 'r1', recipeTitle: '두부조림', done: true, addedAt: '2026-12-23' },
    { id: '4', name: '달걀', amount: '', recipeId: 'gone', done: false, addedAt: '2026-12-23' },
  ];

  it('레시피별로 묶고 직접 적은 재료를 맨 뒤에 둡니다', () => {
    expect(groupByRecipe(list).map((g) => [g.title, g.items.length])).toEqual([
      ['두부조림', 2],
      ['지운 레시피', 1],
      ['직접 적은 재료', 1],
    ]);
  });

  it('복사 글에는 아직 사지 않은 항목만 넣습니다', () => {
    expect(shoppingText(list)).toBe('두부조림\n- 양파 2 개\n\n지운 레시피\n- 달걀\n\n직접 적은 재료\n- 대파 1 대');
  });

  it('저장 형식을 검사합니다', () => {
    expect(list.every(isShoppingItem)).toBe(true);
    expect(isShoppingItem({ id: '1', name: '파', amount: '', done: 'no', addedAt: '2026-12-23' })).toBe(false);
    expect(isShoppingItem({ id: '1', name: '파', done: false, addedAt: '2026-12-23' })).toBe(false);
    expect(isShoppingItem(null)).toBe(false);
  });
});
