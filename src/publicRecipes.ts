/** 공개 레시피는 사용자 기록과 별개로 제공하며 출처별 식별자를 유지합니다. */
import mfds from './data/recipes.json';
import nih from './data/nih-recipes.json';
import nihKo from './data/nih-recipes-ko.json';
import type { Cuisine, Recipe } from './recipes';

export const PUBLIC_SOURCE = mfds.source;
export const NIH_SOURCE = nih.source;
export const PUBLIC_SOURCES = [mfds.source, nih.source];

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
export const PUBLIC_RECIPES: Recipe[] = [...korean,...international];
export const isPublicId = (id: string) => id.startsWith('mfds-') || id.startsWith('nih-');
