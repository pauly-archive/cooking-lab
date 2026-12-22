import { describe, expect, it } from 'vitest';
import { PUBLIC_RECIPES, PUBLIC_SOURCE, NIH_SOURCE, isPublicId } from './publicRecipes';
import { isCuisine, isRecipe } from './recipes';

describe('공개 레시피', () => {
  it('출처와 이용 조건이 붙어 있습니다', () => {
    expect(PUBLIC_SOURCE.name).toContain('식품의약품안전처');
    expect(PUBLIC_SOURCE.license).toContain('제한 없음');
  });
  it('모든 레시피가 앱의 자료 모양에 맞고 재료와 순서가 있습니다', () => {
    expect(PUBLIC_RECIPES.length).toBeGreaterThan(0);
    for (const r of PUBLIC_RECIPES) {
      expect(isRecipe(r)).toBe(true);
      expect(r.ingredients.length).toBeGreaterThan(0);
      expect(r.steps.length).toBeGreaterThan(0);
      if(r.id.startsWith('mfds-')) expect(r.steps.every((s) => !/^\d+\./.test(s))).toBe(true);
      expect(isPublicId(r.id)).toBe(true);
    }
  });
});


it('NIH 레시피의 수량, 원본 출처, 고유 ID와 한국어 제목을 검증합니다', () => {
  const international=PUBLIC_RECIPES.filter(r=>r.id.startsWith('nih-'));
  expect(international).toHaveLength(54);
  expect(new Set(PUBLIC_RECIPES.map(r=>r.id)).size).toBe(PUBLIC_RECIPES.length);
  expect(NIH_SOURCE.license).toBe('Public domain');
  for(const r of international){
    expect(r.originalTitle).toBeTruthy();
    expect(r.title).toMatch(/[가-힣]/);
    expect(r.sourceUrl).toMatch(/^https:\/\/www\.nhlbi\.nih\.gov\//);
    expect(r.sourceBook).toBeTruthy();
    expect(r.attribution).toBeTruthy();
    expect(r.servings).toBeGreaterThan(0);
    expect(r.ingredients.every(i=>i.name.trim()&&(i.amount===null||i.amount>0))).toBe(true);
  }
  const lumpia=international.find(r=>r.title.includes('룸피아'))!;
  expect(lumpia.ingredients.some(i=>i.group==='For filling')).toBe(true);
  expect(lumpia.ingredients.every(i=>!/^For .+:$/i.test(i.name))).toBe(true);
});

describe('NIH 레시피 한국어 번역', () => {
  it('54개 모두 번역을 쓰고 원문을 함께 보관합니다', async () => {
    const { PUBLIC_RECIPES } = await import('./publicRecipes');
    const nih = PUBLIC_RECIPES.filter((r) => r.id.startsWith('nih-'));
    expect(nih.length).toBe(54);
    for (const r of nih) {
      expect(r.translated).toBe(true);
      expect(r.originalSteps?.length).toBe(r.steps.length);
      expect(r.ingredients.every((i) => /[가-힣]/.test(i.name) && !!i.original)).toBe(true);
      expect(r.steps.every((s) => /[가-힣]/.test(s))).toBe(true);
    }
  });
  it('원본과 개수가 다르면 영문을 그대로 씁니다', async () => {
    const { translate } = await import('./publicRecipes');
    const r = { id: 'x', ingredients: [{ name: 'salt', amount: null, unit: '' }], steps: ['Mix.', 'Serve.'] };
    expect(translate(r, { x: { i: ['소금'], s: ['섞습니다.'] } })).toEqual({ ingredients: r.ingredients, steps: r.steps });
    expect(translate(r, { x: { i: ['소금'], s: ['섞습니다.', '냅니다.'] } }).steps).toEqual(['섞습니다.', '냅니다.']);
  });
});

describe('NIH 시간과 제공량 표기', () => {
  it('시간을 한국어로 바꾸고 제공량은 영문이 남지 않습니다', async () => {
    const { timeKo, PUBLIC_RECIPES } = await import('./publicRecipes');
    expect(timeKo('1 hour 30 minutes')).toBe('1시간 30분');
    expect(timeKo('about an hour')).toBe('about an hour');
    for (const r of PUBLIC_RECIPES.filter((x) => x.id.startsWith('nih-'))) {
      for (const v of [r.prepTime, r.cookTime, r.servingSize]) if (v) expect(v).not.toMatch(/[a-z]/i);
    }
  });
});

describe('첫 화면용 출처 정보', () => {
  it('자료 파일의 출처와 같습니다', async () => {
    const { DATA_SOURCES } = await import('./publicRecipes');
    const { WIKIBOOKS_SOURCE } = await import('./publicRecipes');
    for (const [a, b] of [[PUBLIC_SOURCE, DATA_SOURCES.mfds], [NIH_SOURCE, DATA_SOURCES.nih], [WIKIBOOKS_SOURCE, DATA_SOURCES.wb]] as const) {
      expect(a.name).toBe(b.name); expect(a.url).toBe(b.url); expect(a.license).toBe(b.license);
    }
  });
});

describe('위키북스 레시피', () => {
  it('모두 판 번호가 맞는 번역을 쓰고 출처 표시를 갖춥니다', async () => {
    const { PUBLIC_RECIPES } = await import('./publicRecipes');
    const wb = PUBLIC_RECIPES.filter((r) => r.id.startsWith('wb-'));
    expect(wb).toHaveLength(42);
    for (const r of wb) {
      expect(isRecipe(r)).toBe(true);
      expect(isPublicId(r.id)).toBe(true);
      expect(r.translated).toBe(true);
      expect(r.title).toMatch(/[가-힣]/);
      expect(r.sourceLicense).toBe('CC BY-SA 4.0');
      expect(r.licenseUrl).toBe('https://creativecommons.org/licenses/by-sa/4.0/');
      expect(r.sourceUrl).toMatch(/^https:\/\/en\.wikibooks\.org\/w\/index\.php\?title=Cookbook:.+&oldid=\d+$/);
      expect(r.historyUrl).toMatch(/action=history$/);
      expect(r.attribution).toContain('위키북스 기여자');
      expect(r.attribution).toContain(r.sourceUrl!.split('oldid=')[1] + '판');
      expect(r.ingredients.every((i) => /[가-힣]/.test(i.name) && !!i.original && !i.name.includes('|'))).toBe(true);
      expect(r.ingredients.every((i) => !i.group || /[가-힣]/.test(i.group))).toBe(true);
      expect(r.originalSteps).toHaveLength(r.steps.length);
      expect(r.notes?.length ?? 0).toBe(r.originalNotes?.length ?? 0);
      expect([r.title, ...r.steps, ...(r.notes ?? []), ...r.ingredients.map((i) => i.name)].join(' ')).not.toMatch(/[·・]/);
    }
  });
  it('요리 종류와 나라 태그는 위키북스 분류를 따릅니다', async () => {
    const { PUBLIC_RECIPES } = await import('./publicRecipes');
    const { default: data } = await import('./data/wikibooks-recipes.json');
    const count: Record<string, number> = {};
    for (const src of data.recipes) {
      const r = PUBLIC_RECIPES.find((x) => x.id === src.id)!;
      expect(isCuisine(src.cuisine)).toBe(true);
      expect(data.source.categories).toContain(src.category);
      expect(r.cuisine).toBe(src.cuisine);
      if (src.country === '한국') expect(r.tags).not.toContain('한국');
      else expect(r.tags[0]).toBe(src.country);
      count[r.cuisine!] = (count[r.cuisine!] ?? 0) + 1;
    }
    expect(count).toEqual({ 한식: 8, 일식: 4, 중식: 4, 동남아: 8, 양식: 13, 기타: 5 });
  });
  it('이미 있는 NIH 레시피와 같은 요리는 넣지 않습니다', async () => {
    const { default: data } = await import('./data/wikibooks-recipes.json');
    const pages = data.recipes.map((r) => r.page).join(' ');
    expect(pages).not.toMatch(/Summer Rolls|Adobo|Minestrone/);
  });
  it('양이 숫자와 단위뿐이면 인분에 맞춰 바꾸고, 범위는 글로 둡니다', async () => {
    const { PUBLIC_RECIPES } = await import('./publicRecipes');
    const bibimbap = PUBLIC_RECIPES.find((r) => r.id === 'wb-bibimbap')!;
    expect(bibimbap.servings).toBe(3);
    expect(bibimbap.ingredients[1]).toMatchObject({ name: '참기름', amount: 2, unit: '큰술', group: '당근나물' });
    expect(bibimbap.ingredients[4]).toMatchObject({ name: '소금', amount: null, note: '1~2꼬집' });
    expect(bibimbap.dishId).toBe('Q648352');
    const kimchi = PUBLIC_RECIPES.find((r) => r.id === 'wb-cabbage-kimchi')!;
    expect(kimchi.servings).toBe(0);
    expect(kimchi.totalTime).toBe('3~6일');
  });
  it('원문 판이 바뀌면 영문 원문을 보여 주고 번역했다고 적지 않습니다', async () => {
    const { wikibooksRecipe } = await import('./publicRecipes');
    const src = { id: 'wb-x', page: 'Cookbook:X', title: 'X', revid: 2, revisionTime: '', url: 'https://en.wikibooks.org/w/index.php?title=Cookbook:X&oldid=2', historyUrl: 'https://en.wikibooks.org/w/index.php?title=Cookbook:X&action=history', servings: null, time: '', ingredients: [{ text: '1 cup rice' }], steps: ['Cook.'], notes: [] };
    const t = { revid: 1, title: '엑스', tags: [], i: ['쌀|1컵'], s: ['짓습니다.'], n: [] };
    const old = wikibooksRecipe(src, t);
    expect(old.translated).toBeUndefined();
    expect(old.ingredients[0].name).toBe('1 cup rice');
    expect(old.steps).toEqual(['Cook.']);
    expect(old.attribution).not.toContain('번역');
    const same = wikibooksRecipe(src, { ...t, revid: 2 });
    expect(same.translated).toBe(true);
    expect(same.ingredients[0]).toMatchObject({ name: '쌀', amount: 1, unit: '컵', original: '1 cup rice' });
  });
});

it('위키북스 레시피의 요리 사전 연결은 사전에 있는 같은 나라 항목만 가리킵니다', async () => {
  const { PUBLIC_RECIPES } = await import('./publicRecipes');
  const { default: dishes } = await import('../public/data/dishes.json');
  const { default: wb } = await import('./data/wikibooks-recipes.json');
  const byId = new Map(dishes.dishes.map((d) => [d.id, d]));
  const country = new Map(wb.recipes.map((r) => [r.id, r.country]));
  const linked = PUBLIC_RECIPES.filter((r) => r.dishId);
  expect(linked.length).toBe(37);
  for (const r of linked) {
    const dish = byId.get(r.dishId!);
    expect(dish, r.id).toBeDefined();
    expect(dish!.countries, r.id).toContain(country.get(r.id));
  }
});
