import { describe, expect, it } from 'vitest';
import data from '../public/data/dishes.json';
import { commonKinds, dishCountries, dishMatches, isDishData, type Dish, type DishData } from './DishesPage';

describe('요리 사전 자료', () => {
  it('화면이 받는 모양에 맞고 항목이 겹치지 않습니다', () => {
    expect(isDishData(data)).toBe(true);
    expect(data.dishes.length).toBeGreaterThan(300);
    expect(new Set(data.dishes.map((d) => d.id)).size).toBe(data.dishes.length);
    expect(data.source.license).toBe('CC0 1.0');
  });
  it('사진은 위키미디어 공용 파일이고 이용 조건과 지은이가 있습니다', () => {
    const allowed = /^(CC BY(-SA)? [234]\.\d|CC0|Public domain)$/;
    for (const d of data.dishes as Dish[]) {
      if (!d.image) continue;
      expect(d.image.url).toMatch(/^https:\/\/upload\.wikimedia\.org\/[^?]+$/);
      expect(d.image.page).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(d.image.license).toMatch(allowed);
      expect(d.image.author.trim()).not.toBe('');
    }
  });
  it('항목마다 나라가 있고 열다섯 나라에 고루 항목이 있습니다', () => {
    const names = data.source.countries.map((c) => c.name);
    expect(names).toEqual(['한국', '일본', '중국', '태국', '베트남', '인도네시아', '필리핀', '말레이시아', '이탈리아', '프랑스', '스페인', '그리스', '독일', '멕시코', '인도']);
    for (const d of data.dishes) {
      expect(d.countries.length).toBeGreaterThan(0);
      for (const c of d.countries) expect(names).toContain(c);
    }
    const count = (name: string) => data.dishes.filter((d) => d.countries.includes(name)).length;
    expect(count('한국')).toBeGreaterThanOrEqual(369);
    for (const name of names) expect(count(name)).toBeGreaterThanOrEqual(20);
  });
  it('가운데점과 사람이 뺀 상품 이름이 없습니다', () => {
    expect(JSON.stringify(data)).not.toMatch(/[·ㆍ・]/);
    const ids = new Set(data.dishes.map((d) => d.id));
    for (const id of ['Q13577382', 'Q12599371', 'Q871311']) expect(ids.has(id)).toBe(false);
  });
});

describe('요리 사전 찾기', () => {
  const d: Dish = { id: 'Q1', name: '비빔밥', en: 'bibimbap', desc: '밥에 나물을 비벼 먹는 요리', kinds: ['쌀 요리'], materials: ['고추장', '나물'] };
  it('이름, 영어 이름, 설명, 분류, 재료로 찾습니다', () => {
    expect(dishMatches(d, '')).toBe(true);
    expect(dishMatches(d, 'Bibim')).toBe(true);
    expect(dishMatches(d, '고추장')).toBe(true);
    expect(dishMatches(d, '쌀 요리')).toBe(true);
    expect(dishMatches(d, '냉면')).toBe(false);
  });
  it('여러 항목에 붙은 분류만 많은 순서로 고릅니다', () => {
    const list = [d, { ...d, id: 'Q2', kinds: ['쌀 요리', '죽'] }, { ...d, id: 'Q3', kinds: ['죽'] }];
    expect(commonKinds(list, 2)).toEqual(['쌀 요리', '죽']);
    expect(commonKinds(list, 3)).toEqual([]);
  });
  it('나라 목록은 자료의 순서를 따르고 예전 자료에서는 항목의 나라를 모읍니다', () => {
    const source = { name: '', url: '', license: 'CC0 1.0', fetchedAt: 'x', rule: '' };
    const list = [
      { ...d, countries: ['일본'] },
      { ...d, id: 'Q2', countries: ['한국', '일본'] },
    ];
    const withOrder: DishData = { source: { ...source, countries: [{ name: '한국', cuisine: 'Q647500' }, { name: '중국', cuisine: 'Q10876842' }, { name: '일본', cuisine: 'Q234138' }] }, dishes: list };
    expect(dishCountries(withOrder)).toEqual(['한국', '일본']);
    expect(dishCountries({ source, dishes: list })).toEqual(['일본', '한국']);
    expect(dishCountries({ source, dishes: [d] })).toEqual([]);
  });
  it('잘못된 자료는 받지 않습니다', () => {
    expect(isDishData({ source: { fetchedAt: 'x', license: 'CC0 1.0' }, dishes: [{ ...d, id: 'x' }] })).toBe(false);
    expect(isDishData({ source: { fetchedAt: 'x', license: 'CC0 1.0' }, dishes: [{ ...d, image: { url: 'http://a', page: 'https://b', author: 'a', license: 'CC0', licenseUrl: 'https://c' } }] })).toBe(false);
    expect(isDishData({ source: { fetchedAt: 'x', license: 'CC0 1.0' }, dishes: [{ ...d, countries: '일본' }] })).toBe(false);
    expect(isDishData({ source: { fetchedAt: 'x', license: 'CC0 1.0', countries: [{ name: '일본', cuisine: 'x' }] }, dishes: [d] })).toBe(false);
    // 나라가 없는 예전 자료도 받습니다
    expect(isDishData({ source: { fetchedAt: 'x', license: 'CC0 1.0' }, dishes: [d] })).toBe(true);
  });
});
