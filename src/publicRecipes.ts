/** 공개 레시피는 사용자 기록과 별개로 제공하며 출처별 식별자를 유지합니다. */
import mfds from './data/recipes.json';
import nih from './data/nih-recipes.json';
import nihKo from './data/nih-recipes-ko.json';
import wb from './data/wikibooks-recipes.json';
import wbKo from './data/wikibooks-recipes-ko.json';
import { parseQuantity, type Cuisine, type Ingredient, type Recipe } from './recipes';
import type { WikiRecipe } from './wikitext';

export { PUBLIC_SOURCE, NIH_SOURCE, WIKIBOOKS_SOURCE, PUBLIC_SOURCES, isPublicId } from './publicSources';
export const DATA_SOURCES = { mfds: mfds.source, nih: nih.source, wb: wb.source };

const korean: Recipe[] = mfds.recipes.map((r) => ({
  id: r.id, title: r.title, servings: r.servings,
  ingredients: r.ingredients.map((i) => ({ name: i.name, amount: i.amount, unit: i.unit, note: i.note || undefined })),
  steps: r.steps, tags: [r.category, r.method].filter((t) => t && t !== '기타'),
  memo: '', fav: false, createdAt: mfds.source.fetchedAt, cuisine: '한식',
  source: mfds.source.name, sourceUrl: mfds.source.url, sourceLicense: mfds.source.license,
  tip: r.tip, nutrition: { kcal: r.nutrition.kcal, sodium: r.nutrition.sodium },
}));

// 검색용 분류는 제목을 바탕으로 붙입니다. 원자료의 요리 분류가 아닙니다.
function classify(title: string): { cuisine: Cuisine; tags: string[] } {
  const en=title.toLowerCase();
  const tags=[['샐러드',/salad/],['수프',/soup|stew/],['생선',/salmon|fish|tuna|cod|tilapia/],['닭고기',/chicken/],['콩',/beans|lentil|chickpea/],['파스타',/pasta|spaghetti|penne|fusilli|bolognese/],['간식',/cake|shake|smoothie|parfait|custard|compote|grapesicles/],['채소',/asparagus|spinach|vegetable|zucchini|beets|potato/],['과일',/fruit|mango|strawberry|grape/]].filter((pair)=>(pair[1] as RegExp).test(en)).map(pair=>String(pair[0]));
  const cuisine: Cuisine=/lumpia|adobong|vietnamese/.test(en)?'동남아':/asian|wiki rice/.test(en)?'기타':/creole|caribbean|south|hawaiian|tuscan|minestrone|picadillo|pizza|pasta|fricassee|bolognese|burger|couscous/.test(en)?'양식':'기타';
  return {cuisine,tags};
}
type Translation = { i: string[]; s: string[] };
const translations = nihKo.recipes as Record<string, Translation | undefined>;
const servingKo = nihKo.servingSize as Record<string, string | undefined>;
/** 원자료의 영문 시간 표기를 한국어로 바꿉니다. 모르는 형식은 그대로 둡니다 */
export function timeKo(t?: string) {
  if (!t) return t;
  const ko = t.replace(/(\d+)\s*hours?/g, '$1시간').replace(/(\d+)\s*minutes?/g, '$1분');
  return /[a-z]/i.test(ko) ? t : ko;
}
/** 번역 개수가 원본과 맞을 때만 씁니다. 원본을 다시 받아 단계가 바뀌면 영문을 그대로 보여 줍니다 */
export function translate(r: { id: string; ingredients: Recipe['ingredients']; steps: string[] }, table: Record<string, Translation | undefined> = translations) {
  const t = table[r.id];
  if (!t || t.i.length !== r.ingredients.length || t.s.length !== r.steps.length) return { ingredients: r.ingredients, steps: r.steps };
  return {
    ingredients: r.ingredients.map((x, k) => ({ ...x, name: t.i[k], original: x.name })),
    steps: t.s, originalSteps: r.steps, translated: true as const,
  };
}
const international: Recipe[] = nih.recipes.map(r=>({
  id:r.id,title:r.title,originalTitle:r.originalTitle,servings:r.servings,...translate(r),
  ...classify(r.originalTitle),memo:'',fav:false,createdAt:nih.source.fetchedAt,source:nih.source.name,
  sourceUrl:r.url,sourceLicense:nih.source.license,attribution:nih.source.attribution,sourceBook:r.sourceBook,
  language:'en',prepTime:timeKo(r.prepTime),cookTime:timeKo(r.cookTime),servingSize:(r.servingSize&&servingKo[r.servingSize])||r.servingSize,nutrition:r.nutrition,
}));

/** scripts/fetch-wikibooks-recipes.mjs 가 만든 원문 한 건 */
type WikiSource = WikiRecipe & { id: string; page: string; title: string; cuisine?: Cuisine; country?: string; category?: string; revid: number; revisionTime: string; url: string; historyUrl: string };
export type WikiTranslation = { revid: number; title: string; dish?: string; time?: string; tags: string[]; g?: Record<string, string>; i: string[]; s: string[]; n: string[] };
const wikiTranslations = wbKo.recipes as Record<string, WikiTranslation | undefined>;

/** 번역 재료 글은 이름|양 모양입니다. 양이 숫자와 단위뿐이면 인분에 맞춰 바꾸고, 범위나 설명이 붙으면 글 그대로 둡니다 */
function wikiIngredient(line: string): Pick<Ingredient, 'name' | 'amount' | 'unit' | 'note'> {
  const [name, qty = ''] = line.split('|');
  const q = parseQuantity(qty);
  return q ? { name, ...q } : { name, amount: null, unit: '', ...(qty ? { note: qty } : {}) };
}

/**
 * 위키북스 레시피는 누구나 고칠 수 있으므로 옮긴 판 번호를 함께 둡니다.
 * 번역은 원문 판 번호와 재료, 순서, 참고 개수가 모두 맞을 때만 씁니다. 하나라도 다르면 영문 원문을 보여 줍니다.
 */
export function wikibooksRecipe(r: WikiSource, t: WikiTranslation | undefined = wikiTranslations[r.id]): Recipe {
  const ok = !!t && t.revid === r.revid && t.i.length === r.ingredients.length && t.s.length === r.steps.length && t.n.length === r.notes.length;
  const base = {
    id: r.id, title: t?.title ?? r.title, originalTitle: r.title, servings: r.servings ?? 0,
    // 나라 태그는 위키북스 분류에서 붙입니다. 한식은 요리 종류로 이미 구분되므로 붙이지 않습니다
    tags: [...(r.country && r.country !== '한국' ? [r.country] : []), ...(t?.tags ?? [])],
    memo: '', fav: false, createdAt: wb.source.fetchedAt, cuisine: r.cuisine ?? '한식',
    source: wb.source.name, sourceUrl: r.url, historyUrl: r.historyUrl, sourceLicense: wb.source.license, licenseUrl: wb.source.licenseUrl,
    language: 'en' as const,
    ...(t?.dish ? { dishId: t.dish } : {}),
    attribution: `위키북스 기여자가 쓴 ${r.page} 문서의 ${r.revid}판을 바탕으로 이 사이트가 위키 문법을 정리했습니다.${ok ? ' 한국어 번역도 이 사이트가 했으며 원문과 같은 CC BY-SA 4.0 조건으로 공개합니다.' : ''} 사진은 쓰지 않았습니다.`,
  };
  if (!ok) {
    return {
      ...base,
      ingredients: r.ingredients.map((i) => ({ name: i.text, amount: null, unit: '', ...(i.group ? { group: i.group } : {}) })),
      steps: r.steps, ...(r.notes.length ? { notes: r.notes } : {}), ...(r.time ? { totalTime: r.time } : {}),
    };
  }
  return {
    ...base,
    ingredients: r.ingredients.map((x, k) => ({ ...wikiIngredient(t.i[k]), original: x.text, ...(x.group ? { group: t.g?.[x.group] ?? x.group } : {}) })),
    steps: t.s, originalSteps: r.steps, translated: true,
    ...(t.n.length ? { notes: t.n, originalNotes: r.notes } : {}),
    ...(t.time || r.time ? { totalTime: t.time || r.time } : {}),
  };
}
const wikibooks: Recipe[] = (wb.recipes as WikiSource[]).map((r) => wikibooksRecipe(r));

export const PUBLIC_RECIPES: Recipe[] = [...korean,...international,...wikibooks];
