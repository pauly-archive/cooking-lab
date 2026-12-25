/**
 * 냉장고 재료로 레시피 찾기
 *
 * 가진 재료로 공개 레시피와 내 레시피를 "가진 재료 수 / 전체 재료 수"가 큰 순서로 고르고 빠진 재료를 보여 줍니다.
 * 재료 이름 정리는 기존 규칙을 씁니다. 쉼표나 쌍점 앞의 짧은 이름(recipes.ts 의 shortName), 괄호 속 설명 떼기와
 * 빈칸 하나로 줄이기와 끝의 양과 단위 떼기(scripts/recipe-normalize.mjs 의 parseItem)입니다.
 * 가진 재료와 레시피 재료가 맞는지는 레시피 목록의 가진 재료 찾기와 같은 matchesIngredient 로 봅니다.
 * 이름에 넣은 말이 들어 있으면 맞다고 보고, 영문 원자료 재료는 확인한 한국어 검색어로도 찾습니다.
 */
import { matchesIngredient, shortName, type Ingredient, type Recipe } from './recipes';

/**
 * 이름 끝에서 뗄 양의 단위입니다. scripts/recipe-normalize.mjs 의 parseItem 단위와 recipes.ts 의 parseQuantity 단위를 합치고,
 * 번역한 공개 레시피 재료 이름 끝에 실제로 붙어 있는 캔, 팩, 병, 상자, 방울, 조각, 가닥을 더했습니다. 8~10가닥 같은 범위도 뗍니다
 */
const UNITS = 'g|kg|ml|mL|L|개|큰술|작은술|컵|장|쪽|줄기|마리|모|대|알|봉지|cm|통|꼬집|온스|파운드|캔|팩|병|상자|방울|조각|가닥';
const NUMBER = String.raw`(?:\d+(?:\.\d+)?(?:\/\d+)?[½¼¾⅓⅔⅛]?(?:\s*[~–-]\s*\d+)?|[½¼¾⅓⅔⅛])`;
const AMOUNT_TAIL = new RegExp(String.raw`\s+(?:각\s*)?${NUMBER}\s*(?:${UNITS})?분?$|\s+(?:약간|적당량|조금)$`);

/** 재료 이름을 찾기와 묶기에 쓰는 짧은 이름으로 정리합니다. 예: "마늘 2쪽" → "마늘", "두부(부침용)" → "두부" */
export function ingredientKey(name: string): string {
  let s = shortName(name).replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 3; i++) {
    const t = s.replace(AMOUNT_TAIL, '').trim();
    if (t === s || !t) break;
    s = t;
  }
  return s;
}

/**
 * "기본 양념은 있다고 보기"를 고르면 가진 재료로 셀 양념입니다. 이 사이트가 정한 목록이고 공식 기준은 아닙니다.
 * 묶음마다 앞의 이름이 대표 이름이고, 뒤의 이름은 공개 레시피 재료에 실제로 나오는 같은 양념의 다른 이름입니다.
 * "짠 간장이나 소금", "올리브유나 카놀라유"처럼 기본 양념으로 대신할 수 있다고 적힌 재료도 넣었습니다.
 * 올리브유, 참기름, 식초는 집마다 갖춘 정도가 달라 넣지 않았습니다. 단맛 간장(케찹 마니스)은 간장과 다른 양념이라 넣지 않았습니다.
 * 이름을 정리한 뒤 글자 그대로 같을 때만 기본 양념으로 봅니다. 물엿, 콩나물처럼 이름에 들어 있기만 한 재료는 기본 양념이 아닙니다.
 */
export const BASIC_SEASONINGS: readonly (readonly string[])[] = [
  ['소금', '바다 소금', '코셔 소금', '천일염이나 다른 굵은소금', '소금과 후추'],
  ['후추', '후춧가루', '흰 후추', '흰 후춧가루', '갓 간 후추', '통후추', '흰 통후추', '검은 통후추', '백후추'],
  ['물', '찬물', '얼음물', '따뜻한 물'],
  ['설탕', '흰 설탕', '황설탕', '꾹꾹 눌러 담은 황설탕'],
  ['간장', '저염 간장', '저염간장', '짠 간장이나 소금'],
  ['식용유', '식물성 기름', '카놀라유', '식용유 스프레이', '코팅용 식용유 스프레이', '튀김용 식용유', '식용유나 땅콩기름', '올리브유나 카놀라유', '올리브유나 다른 기름'],
];
const BASIC = new Set(BASIC_SEASONINGS.flat());
/** 화면에 보여 줄 대표 이름. 예: 소금, 후추, 물, 설탕, 간장, 식용유 */
export const BASIC_NAMES = BASIC_SEASONINGS.map((g) => g[0]);
export const isBasic = (key: string) => BASIC.has(key);

/** 자동 완성에 쓸 재료 이름입니다. 여러 레시피에 나오는 이름부터 둡니다 */
export function ingredientNames(recipes: Recipe[]): string[] {
  const count = new Map<string, number>();
  for (const r of recipes) for (const k of new Set(r.ingredients.map((i) => ingredientKey(i.name)))) if (k) count.set(k, (count.get(k) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko')).map(([k]) => k);
}

export interface FridgeMatch {
  recipe: Recipe;
  /** 가진 재료로 센 재료 이름. 기본 양념으로 센 것도 들어 있습니다 */
  have: string[];
  /** 기본 양념으로 센 재료 이름 */
  basics: string[];
  missing: string[];
  /** 같은 이름을 하나로 센 전체 재료 수 */
  total: number;
}

/**
 * 가진 재료가 하나라도 들어간 레시피를 "가진 재료 수 / 전체 재료 수"가 큰 순서로 돌려줍니다.
 * 비율이 같으면 빠진 재료가 적은 것, 그다음 가진 재료가 많은 것, 그다음 이름순입니다.
 * 같은 이름의 재료가 두 번 나오면 하나로 셉니다. 기본 양념만 맞는 레시피는 넣지 않습니다.
 */
export function findRecipes(recipes: Recipe[], chips: string[], basics: boolean): FridgeMatch[] {
  const words = [...new Set(chips.map((c) => c.trim()).filter(Boolean))];
  if (!words.length) return [];
  const out: FridgeMatch[] = [];
  for (const recipe of recipes) {
    const byKey = new Map<string, Ingredient[]>();
    for (const i of recipe.ingredients) {
      const k = ingredientKey(i.name);
      if (k) byKey.set(k, [...(byKey.get(k) ?? []), i]);
    }
    let hit = false;
    const m: FridgeMatch = { recipe, have: [], basics: [], missing: [], total: byKey.size };
    for (const [k, list] of byKey) {
      if (list.some((i) => words.some((w) => matchesIngredient(i, w)))) {
        hit = true;
        m.have.push(k);
      } else if (basics && isBasic(k)) {
        m.have.push(k);
        m.basics.push(k);
      } else m.missing.push(k);
    }
    if (hit) out.push(m);
  }
  return out.sort(
    (a, b) =>
      b.have.length * a.total - a.have.length * b.total ||
      a.missing.length - b.missing.length ||
      b.have.length - a.have.length ||
      a.recipe.title.localeCompare(b.recipe.title, 'ko'),
  );
}

/** 주소의 have 값을 칩 목록으로 읽습니다. 쉼표로 나누고 겹치는 이름은 하나만 둡니다 */
export const parseChips = (text: string | null) => [...new Set((text ?? '').split(',').map((s) => s.trim()).filter(Boolean))].slice(0, 30);
