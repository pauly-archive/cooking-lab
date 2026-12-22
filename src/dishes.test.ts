import { describe, expect, it } from 'vitest';
import data from '../public/data/dishes.json';
import { commonKinds, dishMatches, isDishData, type Dish } from './DishesPage';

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
  it('잘못된 자료는 받지 않습니다', () => {
    expect(isDishData({ source: { fetchedAt: 'x', license: 'CC0 1.0' }, dishes: [{ ...d, id: 'x' }] })).toBe(false);
    expect(isDishData({ source: { fetchedAt: 'x', license: 'CC0 1.0' }, dishes: [{ ...d, image: { url: 'http://a', page: 'https://b', author: 'a', license: 'CC0', licenseUrl: 'https://c' } }] })).toBe(false);
  });
});
