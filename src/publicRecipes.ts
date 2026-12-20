/**
 * 공개 레시피
 *
 * 출처: 식품의약품안전처 조리식품의 레시피 DB (공공데이터포털 이용허락범위 제한 없음)
 * scripts/fetch-recipes.mjs 가 만든 src/data/recipes.json 을 읽습니다.
 * 요리 종류(한식 등)는 원자료에 없는 값이라 이 사이트가 붙였습니다. 식약처 자료는 국내 가정식 위주라 한식으로 둡니다.
 */
import data from './data/recipes.json';
import type { Recipe } from './recipes';

export const PUBLIC_SOURCE = data.source;

export const PUBLIC_RECIPES: Recipe[] = data.recipes.map((r) => ({
  id: r.id,
  title: r.title,
  servings: r.servings,
  ingredients: r.ingredients.map((i) => ({ name: i.name, amount: i.amount, unit: i.unit, note: i.note || undefined })),
  steps: r.steps,
  tags: [r.category, r.method].filter((t) => t && t !== '기타'),
  memo: '',
  fav: false,
  createdAt: data.source.fetchedAt,
  cuisine: '한식',
  source: data.source.name,
  tip: r.tip,
  nutrition: { kcal: r.nutrition.kcal, sodium: r.nutrition.sodium },
}));

export const isPublicId = (id: string) => id.startsWith('mfds-');
