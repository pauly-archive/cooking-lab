/**
 * 장보기 목록
 *
 * 레시피 화면에서 고른 재료를 모아 두고 산 것을 체크합니다.
 * 양은 레시피 화면에 보이던 글 그대로 저장합니다. 단위가 서로 다른 재료를 억지로 더하지 않기 위해서입니다.
 * 재료별 보기는 저장된 목록을 바꾸지 않고 화면에서만 이름과 단위가 같은 양을 더합니다.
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

/**
 * 양 글자를 수와 단위로 나눕니다. 레시피 화면이 만든 '1 1/2 큰술', '300 g', '3/4모' 와 직접 적은 '2개' 를 읽습니다.
 * '약간', '2-3 개', '캔(400g)' 처럼 수가 하나로 정해지지 않거나 단위에 숫자가 섞인 글은 null 을 돌려줍니다.
 */
export function parseAmount(text: string): { qty: number; unit: string } | null {
  const t = text.trim();
  let m = t.match(/^(\d+)\s+(\d+)\/(\d+)(.*)$/);
  let qty: number;
  let rest: string;
  if (m) {
    qty = Number(m[1]) + Number(m[2]) / Number(m[3]);
    rest = m[4];
    if (Number(m[3]) === 0) return null;
  } else if ((m = t.match(/^(\d+)\/(\d+)(.*)$/))) {
    if (Number(m[2]) === 0) return null;
    qty = Number(m[1]) / Number(m[2]);
    rest = m[3];
  } else if ((m = t.match(/^(\d+(?:\.\d+)?)(.*)$/))) {
    qty = Number(m[1]);
    rest = m[2];
  } else return null;
  const unit = rest.trim();
  if (!Number.isFinite(qty) || qty <= 0 || /\d/.test(unit) || /^[-–~,./]/.test(unit)) return null;
  return { qty, unit };
}

export interface MergedItem {
  /** 재료 이름. 이름이 글자 그대로 같은 항목끼리만 합칩니다 */
  name: string;
  /** 단위별 합계와 읽지 못한 양 글자. 아직 사지 않은 항목만 세고, 모두 샀으면 전체를 셉니다 */
  amounts: string[];
  /** 이 재료를 담은 레시피 이름. 직접 적은 재료는 '직접 적은 재료' */
  sources: string[];
  ids: string[];
  /** 합친 항목을 모두 샀는지 */
  done: boolean;
  /** 합친 항목 중 산 것의 수 */
  bought: number;
}

/** 단위가 글자 그대로 같은 양끼리만 더합니다. 컵과 그램처럼 다른 단위는 환산하지 않고 따로 적습니다 */
export function sumAmounts(texts: string[]): string[] {
  const sums = new Map<string, number>();
  const other: string[] = [];
  for (const text of texts) {
    if (!text.trim()) continue;
    const a = parseAmount(text);
    if (a) sums.set(a.unit, (sums.get(a.unit) ?? 0) + a.qty);
    else if (!other.includes(text.trim())) other.push(text.trim());
  }
  return [...[...sums].map(([unit, qty]) => `${formatQuantity(qty)} ${unit}`.trim()), ...other];
}

/** 레시피별 목록을 그대로 둔 채, 이름이 같은 재료를 한 줄로 합쳐 보여 줄 목록을 만듭니다 */
export function mergeByName(list: ShoppingItem[]): MergedItem[] {
  const byName = new Map<string, ShoppingItem[]>();
  for (const item of list) byName.set(item.name, [...(byName.get(item.name) ?? []), item]);
  return [...byName].map(([name, items]) => {
    const left = items.filter((x) => !x.done);
    const sources: string[] = [];
    for (const x of items) {
      const s = x.recipeId ? x.recipeTitle || '지운 레시피' : '직접 적은 재료';
      if (!sources.includes(s)) sources.push(s);
    }
    return {
      name,
      amounts: sumAmounts((left.length ? left : items).map((x) => x.amount)),
      sources,
      ids: items.map((x) => x.id),
      done: left.length === 0,
      bought: items.length - left.length,
    };
  });
}

/** 아직 사지 않은 재료를 이름이 같은 것끼리 합쳐 "- 재료 양" 줄로 씁니다 */
export function mergedText(list: ShoppingItem[]): string {
  return mergeByName(list.filter((x) => !x.done))
    .map((m) => `- ${m.name}${m.amounts.length ? ' ' + m.amounts.join(', ') : ''}`)
    .join('\n');
}

/** 이 기기의 지역 시각으로 YYYY-MM-DD 를 씁니다 */
export const localDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * 메신저나 메모장으로 보낼 장보기 글입니다. 글 복사와 공유 버튼이 같은 글을 씁니다.
 * 첫 줄은 제목, 둘째 줄은 날짜, 빈 줄 뒤에 아직 사지 않은 재료를 합친 "- 재료 양" 줄입니다. 꾸밈 기호 없는 평문입니다.
 */
export function shareText(list: ShoppingItem[], date: Date): string {
  const body = mergedText(list);
  return ['장보기 목록', localDate(date), ...(body ? ['', body] : [])].join('\n');
}
