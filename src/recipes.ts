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
  group?: string;
  /** 번역한 공개 레시피의 영문 원문 재료명 */
  original?: string;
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
  sourceUrl?: string;
  sourceLicense?: string;
  attribution?: string;
  sourceBook?: string;
  originalTitle?: string;
  language?: 'en';
  /** 영문 원자료를 이 사이트가 한국어로 옮겼으면 true. 원문 단계는 originalSteps 에 둡니다 */
  translated?: boolean;
  originalSteps?: string[];
  prepTime?: string;
  cookTime?: string;
  servingSize?: string;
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
  isObj(x) && isStr(x.name) && (x.amount === null || isNum(x.amount)) && isStr(x.unit) && (x.note === undefined || isStr(x.note)) && (x.group === undefined || isStr(x.group));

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
  (x.cuisine === undefined || isCuisine(x.cuisine)) &&
  (x.sourceUrl===undefined || (isStr(x.sourceUrl)&&/^https:\/\//.test(x.sourceUrl))) &&
  ['source','sourceLicense','attribution','sourceBook','originalTitle','prepTime','cookTime','servingSize'].every(k=>x[k]===undefined||isStr(x[k])) &&
  (x.language===undefined || x.language==='en');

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

/** 영어 원자료에서 확인 가능한 재료명만 한국어 검색어에 연결합니다. */
const ingredientAliases: [string, RegExp][] = [
  ['닭고기',/\bchicken\b/i],['닭가슴살',/chicken breast/i],['소고기',/\bbeef\b/i],['돼지고기',/\bpork\b/i],['칠면조',/\bturkey\b/i],
  ['연어',/\bsalmon\b/i],['참치',/\btuna\b/i],['대구',/\bcod\b/i],['생선',/\b(fish|salmon|cod|tuna|tilapia)\b/i],['새우',/\bshrimp\b/i],
  ['달걀',/\beggs?\b/i],['계란',/\beggs?\b/i],['우유',/\bmilk\b/i],['요거트',/\byogurt\b/i],['치즈',/\bcheese\b/i],['버터',/\bbutter\b/i],
  ['양파',/\b(?:onions?)\b/i],['마늘',/\bgarlic\b/i],['감자',/\bpotatoes?\b/i],['고구마',/sweet potatoes?/i],['당근',/\bcarrots?\b/i],['토마토',/\btomatoes?\b/i],
  ['파프리카',/bell peppers?/i],['시금치',/\bspinach\b/i],['양배추',/\bcabbage\b/i],['상추',/\blettuce\b/i],['브로콜리',/\bbroccoli\b/i],['샐러리',/\bcelery\b/i],
  ['버섯',/\bmushrooms?\b|shiitake/i],['호박',/squash|pumpkin|zucchini/i],['콩',/\bbeans?\b|chickpeas?|lentils?/i],['병아리콩',/chickpeas?/i],['렌틸콩',/lentils?/i],
  ['쌀',/\brice\b/i],['밀가루',/\bflour\b/i],['파스타',/pasta|spaghetti|fusilli|penne/i],['빵',/\bbread\b/i],['간장',/soy sauce/i],['소금',/\bsalt\b/i],
  ['후추',/black pepper|ground pepper/i],['설탕',/\bsugar\b/i],['꿀',/\bhoney\b/i],['올리브유',/olive oil/i],['참기름',/sesame oil/i],['생강',/\bginger\b/i],
  ['사과',/\bapples?\b/i],['바나나',/\bbananas?\b/i],['딸기',/strawberr(?:y|ies)/i],['오렌지',/\boranges?\b/i],['레몬',/\blemons?\b/i],['망고',/\bmango(?:es)?\b/i],['포도',/\bgrapes?\b/i],['호두',/\bwalnuts?\b/i],['잣',/pine nuts?/i],['땅콩',/\bpeanuts?\b/i],
];
export const koreanIngredientKeywords = (name: string) => ingredientAliases.filter(([,re])=>re.test(name)).map(([k])=>k);
const queryWords = (query: string) => [...new Set(query.toLowerCase().split(/[,\s]+/).map(w=>w.trim()).filter(Boolean))];
export function matchesIngredient(i: Ingredient, word: string): boolean {
  const w = word.toLowerCase();
  return i.name.toLowerCase().includes(w) || (i.original ?? '').toLowerCase().includes(w) || koreanIngredientKeywords(i.original ?? i.name).includes(word);
}

/** 원자료의 미국식 단위 약어를 한국어로 보여 줍니다. 양은 바꾸지 않습니다 */
const UNIT_KO: Record<string, string> = { C: '컵', c: '컵', cup: '컵', cups: '컵', Tbsp: '큰술', tbsp: '큰술', T: '큰술', tsp: '작은술', t: '작은술', oz: '온스', lb: '파운드', lbs: '파운드' };
export const unitLabel = (unit: string) => UNIT_KO[unit] ?? unit;

/** 글 속 화씨 온도 뒤에 섭씨 어림값을 붙입니다. 예: 350 °F → 350 °F, 약 177 °C */
export function withCelsius(text: string): string {
  return text.replace(/(\d+)\s*[°º]\s*F\b/g, (_, f: string) => `${f} °F, 약 ${Math.round(((Number(f) - 32) * 5) / 9)} °C`);
}

/** 재료 태그에는 쉼표 앞의 짧은 이름만 씁니다 */
export const shortName = (name: string) => name.split(/[,:]/)[0].trim();
export function ingredientMatches(r: Recipe, query: string) {
  const words=queryWords(query);
  return { matched: words.filter(w=>r.ingredients.some(i=>matchesIngredient(i,w))).length, total:words.length };
}
export function matchesIngredients(r: Recipe, query: string): boolean {
  const count=ingredientMatches(r,query);
  return count.matched===count.total;
}
export function matchesText(r: Recipe, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [r.title,r.originalTitle||'',r.memo,...r.tags].some(t=>t.toLowerCase().includes(q));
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
