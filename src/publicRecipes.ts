/** 공개 레시피는 사용자 기록과 별개로 제공하며 출처별 식별자를 유지합니다. */
import mfds from './data/recipes.json';
import nih from './data/nih-recipes.json';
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
const international: Recipe[] = nih.recipes.map(r=>({
  id:r.id,title:r.title,originalTitle:r.originalTitle,servings:r.servings,ingredients:r.ingredients,steps:r.steps,
  ...classify(r.originalTitle),memo:'',fav:false,createdAt:nih.source.fetchedAt,source:nih.source.name,
  sourceUrl:r.url,sourceLicense:nih.source.license,attribution:nih.source.attribution,sourceBook:r.sourceBook,
  language:'en',prepTime:r.prepTime,cookTime:r.cookTime,servingSize:r.servingSize,nutrition:r.nutrition,
}));
export const PUBLIC_RECIPES: Recipe[] = [...korean,...international];
export const isPublicId = (id: string) => id.startsWith('mfds-') || id.startsWith('nih-');
