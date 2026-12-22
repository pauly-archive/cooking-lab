import { describe, expect, it } from 'vitest';
import { cleanWikitext, parseRecipe, wikibooksId } from './wikitext';

describe('위키 문법 정리', () => {
  it('링크는 보이는 글만 남기고 틀과 굵게 표시를 지웁니다', () => {
    expect(cleanWikitext("1 [[Cookbook:Pound|lb]] (450 [[Cookbook:Gram|g]]) [[Cookbook:Beef|beef]]")).toBe('1 lb (450 g) beef');
    expect(cleanWikitext("''[[Cookbook:Doenjang|Doenjang]]''")).toBe('Doenjang');
    expect(cleanWikitext('[[Cookbook:Kimchi]] {{lang|kr|김치}}')).toBe('Kimchi');
    expect(cleanWikitext('[[Cookbook:Mixing#Tossing|Toss]] well<ref>x</ref>')).toBe('Toss well');
  });
  it('그림 링크는 설명 속 링크까지 지웁니다', () => {
    expect(cleanWikitext('[[File:Kimbap.jpg|thumb|Rolling [[Cookbook:Gim|gim]]]] Roll it')).toBe('Roll it');
  });
});

const SAMPLE = `__NOTOC__
{{recipesummary|category=Rice recipes|servings=3|Image=[[Image:Bibimbap.jpg|300px]]}}
{{recipe}} | [[Cookbook:Cuisine of Korea|Korean Cuisine]]

'''Bibimbap''' is a meal.

== Ingredients ==

=== Carrot namul ===
* 2 small [[Cookbook:Carrot|carrots]]
* 1–2 [[Cookbook:Pinch|pinches]] [[Cookbook:Salt|salt]]

=== Assembly ===
* [[Cookbook:Gochujang|Gochujang]]

== Procedure ==
[[File:Step.jpg|thumb|A step]]
=== Carrot namul ===
# Cut the carrots into matchsticks.
# [[Cookbook:Boiling|Boil]] them.

=== Assembly ===
==== Simple variation ====
# Place rice in each bowl.
==== Dolsot variation ====
If using dolsots, the preparation is different:
# Rub the dolsots with sesame oil.
=== Serving ===
# Stir and eat.

== Notes, tips, and variations ==
* Sesame seeds expand when ground.

[[Category:Korean recipes]]
[[ko:비빔밥]]`;

describe('레시피 문서 해석', () => {
  const r = parseRecipe(SAMPLE);
  it('요약 틀의 인분을 읽습니다', () => {
    expect(r.servings).toBe(3);
    expect(parseRecipe('{{Recipe summary\n| Category = Korean recipes\n| Difficulty = 2\n}}').servings).toBeNull();
    expect(parseRecipe('{{recipesummary\n| category = Side dish recipes\n| time = 3–6 days\n}}').time).toBe('3–6 days');
  });
  it('재료는 소제목을 묶음으로 남깁니다', () => {
    expect(r.ingredients).toEqual([
      { text: '2 small carrots', group: 'Carrot namul' },
      { text: '1–2 pinches salt', group: 'Carrot namul' },
      { text: 'Gochujang', group: 'Assembly' },
    ]);
  });
  it('순서는 번호 줄만 읽고 소제목을 앞에 붙입니다', () => {
    expect(r.steps).toEqual([
      'Carrot namul: Cut the carrots into matchsticks.',
      'Carrot namul: Boil them.',
      'Assembly, Simple variation: Place rice in each bowl.',
      'Assembly, Dolsot variation: Rub the dolsots with sesame oil.',
      'Serving: Stir and eat.',
    ]);
  });
  it('참고는 분류 링크를 빼고 읽습니다', () => {
    expect(r.notes).toEqual(['Sesame seeds expand when ground.']);
  });
  it('문서 제목으로 ID를 만듭니다', () => {
    expect(wikibooksId('Cookbook:Cabbage Kimchi')).toBe('wb-cabbage-kimchi');
    expect(wikibooksId('Cookbook:Euneo-juk (Korean Sweetfish Porridge)')).toBe('wb-euneo-juk-korean-sweetfish-porridge');
  });
});

describe('여러 나라 레시피 형식', () => {
  it('세미콜론 소제목과 굵은 글씨 소제목을 묶음으로 씁니다', () => {
    const r = parseRecipe(`== Ingredients ==
; For the sauce
* 2 tbsp soy sauce
'''Noodles:'''
* 200 g noodles
== Directions ==
# Boil the noodles.
#* Stir now and then.
#: Drain well.
# Toss with the sauce.
== Warnings ==
* Do not overcook.`);
    expect(r.ingredients).toEqual([
      { text: '2 tbsp soy sauce', group: 'For the sauce' },
      { text: '200 g noodles', group: 'Noodles' },
    ]);
    // 소제목은 새 절이 시작되면 끝납니다
    expect(r.steps).toEqual(['Boil the noodles. Stir now and then. Drain well.', 'Toss with the sauce.']);
    expect(r.notes).toEqual(['Do not overcook.']);
  });
});
