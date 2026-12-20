/**
 * 레시피 자료 모양과 계산 도구
 *
 * 화면과 떨어진 순수 함수만 둡니다. 테스트는 recipes.test.ts 에 있습니다.
 */
import { isArrayOf, isNum, isObj, isStr } from './store';

export interface Ingredient {
  name: string;
  amount: number | null;
  unit: string;
  /** 원문에 함께 적힌 어림 양. 예: 3/4모 */
  note?: string;
}

/** 요리 종류. 재료 태그 색을 정합니다 */
export const CUISINES = ['한식', '일식', '중식', '양식', '동남아', '기타'] as const;
export type Cuisine = (typeof CUISINES)[number];
export const CUISINE_CLASS: Record<Cuisine, string> = {
  한식: 'cuisine-ko',
  일식: 'cuisine-ja',
  중식: 'cuisine-zh',
  양식: 'cuisine-west',
  동남아: 'cuisine-sea',
  기타: 'cuisine-etc',
};
export const isCuisine = (x: unknown): x is Cuisine => (CUISINES as readonly unknown[]).includes(x);

export interface Recipe {
  id: string;
  title: string;
  servings: number;
  ingredients: Ingredient[];
  steps: string[];
  tags: string[];
  memo: string;
  fav: boolean;
  createdAt: string;
  cuisine?: Cuisine;
  /** 공개 레시피면 출처 이름. 직접 적은 레시피는 비어 있습니다 */
  source?: string;
  tip?: string;
  nutrition?: { kcal: number | null; sodium: number | null };
}

export interface CookLog {
  id: string;
  recipeId: string;
  date: string;
  rating: number;
  note: string;
}

export const isIngredient = (x: unknown): x is Ingredient =>
  isObj(x) && isStr(x.name) && (x.amount === null || isNum(x.amount)) && isStr(x.unit) && (x.note === undefined || isStr(x.note));

export const isRecipe = (x: unknown): x is Recipe =>
  isObj(x) &&
  isStr(x.id) &&
  isStr(x.title) &&
  isNum(x.servings) &&
  isArrayOf(isIngredient)(x.ingredients) &&
  isArrayOf(isStr)(x.steps) &&
  isArrayOf(isStr)(x.tags) &&
  isStr(x.memo) &&
  typeof x.fav === 'boolean' &&
  isStr(x.createdAt) &&
  (x.cuisine === undefined || isCuisine(x.cuisine));

export const isLog = (x: unknown): x is CookLog => isObj(x) && isStr(x.id) && isStr(x.recipeId) && isStr(x.date) && isNum(x.rating) && isStr(x.note);

/**
 * 재료 한 줄을 읽습니다. 형식은 "이름 양 단위" 입니다.
 * 예: "양파 1 개", "간장 2큰술", "소금 약간", "밀가루 1/2 컵"
 */
export function parseIngredientLine(line: string): Ingredient | null {
  const s = line.trim();
  if (!s) return null;
  const m = s.match(/^(.+?)\s+(\d+\s+\d+\/\d+|\d+(?:\.\d+)?(?:\/\d+)?)\s*(.*)$/);
  if (!m) return { name: s, amount: null, unit: '' };
  return { name: m[1].trim(), amount: parseAmount(m[2]), unit: m[3].trim() };
}

function parseAmount(t: string): number | null {
  const mixed = t.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const frac = t.match(/^(\d+)\/(\d+)$/);
  if (frac) return Number(frac[2]) === 0 ? null : Number(frac[1]) / Number(frac[2]);
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function ingredientToLine(i: Ingredient): string {
  return i.amount === null ? i.name : `${i.name} ${formatAmount(i.amount)}${i.unit ? ' ' + i.unit : ''}`;
}

/** 소수 둘째 자리까지 보이고 끝의 0은 지웁니다 */
export function formatAmount(n: number): string {
  return String(Math.round(n * 100) / 100);
}

/** 인분에 맞춰 양을 곱합니다. 양이 없는 재료(약간, 적당히)는 그대로 둡니다 */
export function scaleIngredients(list: Ingredient[], from: number, to: number): Ingredient[] {
  if (from <= 0 || to <= 0) return list;
  const k = to / from;
  return list.map((i) => (i.amount === null ? i : { ...i, amount: i.amount * k }));
}

/** 가진 재료 낱말로 레시피를 찾습니다. 모든 낱말이 재료 이름에 들어 있어야 합니다 */
export function matchesIngredients(r: Recipe, query: string): boolean {
  const words = query
    .split(/[,\s]+/)
    .map((w) => w.trim())
    .filter(Boolean);
  if (!words.length) return true;
  return words.every((w) => r.ingredients.some((i) => i.name.includes(w)));
}

export function matchesText(r: Recipe, query: string): boolean {
  const q = query.trim();
  if (!q) return true;
  return r.title.includes(q) || r.tags.some((t) => t.includes(q)) || r.memo.includes(q);
}

export function allTags(list: Recipe[]): string[] {
  return [...new Set(list.flatMap((r) => r.tags))].sort((a, b) => a.localeCompare(b, 'ko'));
}

/**
 * 부피 단위 환산
 * 출처: 미국 FDA 영양표시 규정 21 CFR 101.9(b)(5)(viii)
 * 영양표시 목적에서 1 teaspoon 5 mL, 1 tablespoon 15 mL, 1 cup 240 mL 입니다.
 */
export const US_LABEL_ML = { tsp: 5, tbsp: 15, cup: 240 } as const;

export function toMl(amount: number, unit: keyof typeof US_LABEL_ML): number {
  return amount * US_LABEL_ML[unit];
}
