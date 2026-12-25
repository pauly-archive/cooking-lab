import { describe, expect, it } from 'vitest';
import { addItems, amountText, groupByRecipe, isShoppingItem, itemsFromRecipe, localDate, mergeByName, mergedText, parseAmount, shareText, sumAmounts, type ShoppingItem } from './shopping';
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

  it('공유 글은 제목과 날짜와 아직 사지 않은 재료를 합친 줄입니다', () => {
    expect(shareText(list, new Date(2026, 11, 25, 9, 30))).toBe('장보기 목록\n2026-12-25\n\n- 대파 1 대\n- 양파 2 개\n- 달걀');
    // 같은 이름은 한 줄로 합치고 단위가 같으면 양을 더합니다
    const twice: ShoppingItem[] = [...list, { id: '5', name: '양파', amount: '1 개', recipeId: 'r2', recipeTitle: '카레', done: false, addedAt: '2026-12-24' }];
    expect(shareText(twice, new Date(2026, 0, 5)).split('\n')).toEqual(['장보기 목록', '2026-01-05', '', '- 대파 1 대', '- 양파 3 개', '- 달걀']);
    // 다 샀으면 제목과 날짜만 남습니다
    expect(shareText(list.map((x) => ({ ...x, done: true })), new Date(2026, 11, 25))).toBe('장보기 목록\n2026-12-25');
  });

  it('날짜는 이 기기의 지역 시각으로 씁니다', () => {
    const late = new Date(2026, 11, 31, 23, 59);
    expect(localDate(late)).toBe('2026-12-31');
    expect(localDate(new Date(2027, 0, 1, 0, 1))).toBe('2027-01-01');
  });

  it('저장 형식을 검사합니다', () => {
    expect(list.every(isShoppingItem)).toBe(true);
    expect(isShoppingItem({ id: '1', name: '파', amount: '', done: 'no', addedAt: '2026-12-23' })).toBe(false);
    expect(isShoppingItem({ id: '1', name: '파', done: false, addedAt: '2026-12-23' })).toBe(false);
    expect(isShoppingItem(null)).toBe(false);
  });
});

describe('같은 재료 합쳐 보기', () => {
  const item = (id: string, name: string, amount: string, recipeId?: string, recipeTitle?: string, done = false): ShoppingItem => ({ id, name, amount, recipeId, recipeTitle, done, addedAt: '2026-12-23' });

  it('레시피 화면이 만든 양 글자와 직접 적은 양을 읽습니다', () => {
    expect(parseAmount('1 개')).toEqual({ qty: 1, unit: '개' });
    expect(parseAmount('1 1/2 큰술')).toEqual({ qty: 1.5, unit: '큰술' });
    expect(parseAmount('3/4모')).toEqual({ qty: 0.75, unit: '모' });
    expect(parseAmount('2개')).toEqual({ qty: 2, unit: '개' });
    expect(parseAmount('0.5 kg')).toEqual({ qty: 0.5, unit: 'kg' });
    expect(parseAmount('2')).toEqual({ qty: 2, unit: '' });
  });

  it('수가 하나로 정해지지 않거나 단위에 숫자가 섞인 양은 더하지 않습니다', () => {
    for (const t of ['', '약간', '적당히', '2-3 개', '2~3개', '캔(400g)', '1/0 컵', '0 개', '약 200 g']) expect(parseAmount(t)).toBeNull();
  });

  it('단위가 같은 양만 더하고 다른 단위는 환산하지 않습니다', () => {
    expect(sumAmounts(['1 개', '2 개'])).toEqual(['3 개']);
    expect(sumAmounts(['1/2 컵', '1/4 컵'])).toEqual(['3/4 컵']);
    expect(sumAmounts(['1 1/2 큰술', '1/2 큰술', '1 작은술'])).toEqual(['2 큰술', '1 작은술']);
    expect(sumAmounts(['200 g', '1 컵', '100 g'])).toEqual(['300 g', '1 컵']);
    expect(sumAmounts(['약간', '1 개', '약간', ''])).toEqual(['1 개', '약간']);
  });

  it('이름이 같은 재료를 한 줄로 합치고 담은 레시피를 모읍니다', () => {
    const list = [
      item('a', '양파', '1 개', 'r1', '두부조림'),
      item('b', '간장', '1 1/2 큰술', 'r1', '두부조림'),
      item('c', '양파', '2 개', 'r2', '카레'),
      item('d', '양파', '100 g'),
      item('e', '양파 ', '1 개', 'r3', '볶음밥'),
    ];
    const merged = mergeByName(list);
    expect(merged.map((m) => [m.name, m.amounts, m.sources, m.ids])).toEqual([
      ['양파', ['3 개', '100 g'], ['두부조림', '카레', '직접 적은 재료'], ['a', 'c', 'd']],
      ['간장', ['1 1/2 큰술'], ['두부조림'], ['b']],
      ['양파 ', ['1 개'], ['볶음밥'], ['e']],
    ]);
  });

  it('산 항목은 남은 양에서 빼고 모두 샀으면 전체 양을 보여 줍니다', () => {
    const some = mergeByName([item('a', '대파', '1 대', 'r1', '국', true), item('b', '대파', '2 대', 'r2', '찌개')]);
    expect(some[0]).toMatchObject({ amounts: ['2 대'], done: false, bought: 1 });
    const all = mergeByName([item('a', '대파', '1 대', 'r1', '국', true), item('b', '대파', '2 대', 'r2', '찌개', true)]);
    expect(all[0]).toMatchObject({ amounts: ['3 대'], done: true, bought: 2 });
  });

  it('합친 목록 복사 글에는 아직 사지 않은 재료만 넣습니다', () => {
    const list = [item('a', '양파', '1 개', 'r1', '두부조림'), item('b', '양파', '1 개', 'r2', '카레'), item('c', '소금', '약간'), item('d', '우유', '1 컵', 'r1', '두부조림', true)];
    expect(mergedText(list)).toBe('- 양파 2 개\n- 소금 약간');
  });

  it('합쳐 보기는 저장된 목록을 바꾸지 않습니다', () => {
    const list = [item('a', '양파', '1 개', 'r1', '두부조림'), item('b', '양파', '2 개', 'r2', '카레')];
    const copy = structuredClone(list);
    mergeByName(list);
    mergedText(list);
    expect(list).toEqual(copy);
    expect(groupByRecipe(list).map((g) => g.items.length)).toEqual([1, 1]);
  });
});
