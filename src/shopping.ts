/**
 * 장보기 목록
 *
 * 레시피 화면에서 고른 재료를 모아 두고 산 것을 체크합니다.
 * 양은 레시피 화면에 보이던 글 그대로 저장합니다. 단위가 서로 다른 재료를 억지로 더하지 않기 위해서입니다.
 * 브라우저 저장 키 shopping 에 두며 다른 기록처럼 내보내기와 계정별 동기화에 함께 들어갑니다.
 */
import { formatQuantity, unitLabel, type Ingredient } from './recipes';
import { isObj, isStr } from './store';

export interface ShoppingItem {
  id: string;
  name: string;
  /** 화면에 보이던 양. 양이 없으면 빈 글자 */
  amount: string;
  /** 직접 적은 재료는 비어 있습니다 */
  recipeId?: string;
  recipeTitle?: string;
  done: boolean;
  /** 담은 날짜 YYYY-MM-DD */
  addedAt: string;
}

export const isShoppingItem = (x: unknown): x is ShoppingItem =>
  isObj(x) &&
  isStr(x.id) &&
  isStr(x.name) &&
  isStr(x.amount) &&
  (x.recipeId === undefined || isStr(x.recipeId)) &&
  (x.recipeTitle === undefined || isStr(x.recipeTitle)) &&
  typeof x.done === 'boolean' &&
  isStr(x.addedAt);

/** 레시피 화면의 재료 한 줄과 같은 양 글자를 만듭니다 */
export function amountText(i: Ingredient): string {
  if (i.amount === null) return i.note?.trim() ?? '';
  return `${formatQuantity(i.amount)} ${unitLabel(i.unit)}`.trim();
}

/** 준비했다고 체크한 재료는 빼고 나머지를 장보기 항목으로 바꿉니다 */
export function itemsFromRecipe(
  recipe: { id: string; title: string },
  ingredients: Ingredient[],
  prepared: number[],
  addedAt: string,
): Omit<ShoppingItem, 'id'>[] {
  return ingredients
    .map((i, k) => ({ i, k }))
    .filter(({ i, k }) => !prepared.includes(k) && i.name.trim())
    .map(({ i }) => ({ name: i.name.trim(), amount: amountText(i), recipeId: recipe.id, recipeTitle: recipe.title, done: false, addedAt }));
}

const sameItem = (a: Omit<ShoppingItem, 'id'>, b: Omit<ShoppingItem, 'id'>) =>
  a.name === b.name && a.amount === b.amount && (a.recipeId ?? '') === (b.recipeId ?? '');

/**
 * 새 항목을 목록 뒤에 붙입니다. 아직 사지 않은 같은 항목이 있으면 다시 넣지 않습니다.
 * 버튼을 두 번 눌러도 같은 재료가 두 줄로 생기지 않게 하기 위해서입니다.
 */
export function addItems(list: ShoppingItem[], items: Omit<ShoppingItem, 'id'>[], makeId: () => string): { list: ShoppingItem[]; added: number } {
  const next = [...list];
  let added = 0;
  for (const item of items) {
    if (next.some((x) => !x.done && sameItem(x, item))) continue;
    next.push({ ...item, id: makeId() });
    added++;
  }
  return { list: next, added };
}

export interface ShoppingGroup {
  key: string;
  title: string;
  recipeId?: string;
  items: ShoppingItem[];
}

/** 레시피별로 묶습니다. 직접 적은 재료는 맨 뒤 묶음에 둡니다 */
export function groupByRecipe(list: ShoppingItem[]): ShoppingGroup[] {
  const groups = new Map<string, ShoppingGroup>();
  for (const item of list) {
    const key = item.recipeId ?? '';
    const group = groups.get(key) ?? { key, title: item.recipeId ? item.recipeTitle || '지운 레시피' : '직접 적은 재료', recipeId: item.recipeId, items: [] };
    group.items.push(item);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => (a.key === '' ? 1 : 0) - (b.key === '' ? 1 : 0));
}

/** 아직 사지 않은 항목을 메모장에 붙여 넣기 좋은 글로 만듭니다 */
export function shoppingText(list: ShoppingItem[]): string {
  return groupByRecipe(list.filter((x) => !x.done))
    .map((g) => [g.title, ...g.items.map((x) => `- ${x.name}${x.amount ? ' ' + x.amount : ''}`)].join('\n'))
    .join('\n\n');
}
