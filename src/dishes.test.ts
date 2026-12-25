import { acceptedCC } from '../scripts/photo-license.mjs';
import { describe, expect, it } from 'vitest';
import data from '../public/data/dishes.json';
import { commonKinds, countryGroups, dishCountries, dishMatches, isDishData, type Dish, type DishData } from './DishesPage';

describe('요리 사전 자료', () => {
  it('화면이 받는 모양에 맞고 항목이 겹치지 않습니다', () => {
    expect(isDishData(data)).toBe(true);
    expect(data.dishes.length).toBeGreaterThan(300);
    expect(new Set(data.dishes.map((d) => d.id)).size).toBe(data.dishes.length);
    expect(data.source.license).toBe('CC0 1.0');
  });
  it('사진은 위키미디어 공용 파일이고 이용 조건과 지은이가 있습니다', () => {

    for (const d of data.dishes as Dish[]) {
      if (!d.image) continue;
      expect(d.image.url).toMatch(/^https:\/\/upload\.wikimedia\.org\/[^?]+$/);
      expect(d.image.page).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      if (d.image.license !== 'Public domain') expect(acceptedCC(d.image.license, d.image.licenseUrl)).toBe(true);
      expect(d.image.author.trim()).not.toBe('');
    }
    // 사진 하나는 한 항목에만 쓰고 여러 항목이 같은 사진을 쓰면 이전 자료에서 쓰던 항목에 그대로 둡니다
    const pages = data.dishes.flatMap((d) => (d.image ? [d.image.page] : []));
    expect(new Set(pages).size).toBe(pages.length);
    const page = (id: string) => data.dishes.find((d) => d.id === id)?.image?.page ?? '';
    expect(page('Q60375100')).toMatch(/Jinju_bibimbap/);
    expect(page('Q16180568')).toMatch(/Samhap/);
    // 이전 자료에 없던 항목의 사진도 받습니다
    expect(page('Q1338822')).toMatch(/Samgyeopsal/);
  });
  it('항목마다 나라가 있고 백 나라에 고루 항목이 있습니다', () => {
    const names = data.source.countries.map((c) => c.name);
    expect(names).toEqual([
      '한국', '일본', '중국', '대만', '몽골',
      '태국', '베트남', '인도네시아', '필리핀', '말레이시아', '싱가포르', '라오스', '미얀마', '캄보디아',
      '인도', '이란', '파키스탄', '아프가니스탄', '네팔', '스리랑카', '우즈베키스탄', '카자흐스탄', '키르기스스탄', '타지키스탄',
      '튀르키예', '아르메니아', '조지아', '아제르바이잔', '레바논', '시리아', '팔레스타인', '키프로스', '예멘', '이스라엘', '이라크', '요르단',
      '이탈리아', '스페인', '포르투갈', '그리스', '세르비아', '알바니아', '북마케도니아', '슬로베니아', '크로아티아',
      '프랑스', '독일', '오스트리아', '스위스', '벨기에', '네덜란드',
      '영국', '스웨덴', '핀란드', '노르웨이', '덴마크', '리투아니아', '에스토니아', '아일랜드', '라트비아', '아이슬란드',
      '폴란드', '헝가리', '우크라이나', '벨라루스', '러시아', '체코', '루마니아', '불가리아', '슬로바키아', '몰도바',
      '미국', '캐나다',
      '멕시코', '브라질', '페루', '칠레', '아르헨티나', '콜롬비아', '베네수엘라', '볼리비아', '파라과이', '우루과이', '에콰도르', '자메이카', '니카라과',
      '이집트', '모로코', '알제리', '튀니지', '리비아',
      '나이지리아', '에티오피아', '남아프리카 공화국', '가나', '에리트레아', '카메룬', '세네갈',
      '오스트레일리아', '뉴질랜드',
    ]);
    for (const d of data.dishes) {
      expect(d.countries.length).toBeGreaterThan(0);
      for (const c of d.countries) expect(names).toContain(c);
    }
    const count = (name: string) => data.dishes.filter((d) => d.countries.includes(name)).length;
    expect(count('한국')).toBeGreaterThanOrEqual(378);
    for (const name of names) expect(count(name)).toBeGreaterThanOrEqual(5);
  });
  it('나라마다 지역이 있고 같은 지역 나라는 붙어 있습니다', () => {
    const regions = data.source.countries.map((c) => c.region);
    for (const r of regions) expect(r).toMatch(/^(동|동남|남|중앙|서)아시아$|^(남|서|북|동)유럽$|^북아메리카$|^라틴아메리카와 카리브$|^(북|사하라 이남 )아프리카$|^오스트레일리아와 뉴질랜드$/);
    const order = regions.filter((r, i) => r !== regions[i - 1]);
    expect(new Set(order).size).toBe(order.length);
    expect(countryGroups(data as DishData).map((g) => g.region)).toEqual(order);
  });
  it('가운데점과 사람이 뺀 항목이 없습니다', () => {
    expect(JSON.stringify(data)).not.toMatch(/[·ㆍ・]/);
    const ids = new Set(data.dishes.map((d) => d.id));
    for (const id of ['Q13577382', 'Q12599371', 'Q871311', 'Q525586', 'Q16162787', 'Q16726459']) expect(ids.has(id)).toBe(false);
    // 요리가 아니거나 한 나라 요리로 보기 어려워 뺀 항목
    const excluded = ['Q15645384', 'Q7540', 'Q578307', 'Q10286140', 'Q28165', 'Q208021', 'Q83124', 'Q10261845', 'Q57271754', 'Q873761', 'Q231458', 'Q495857', 'Q743144', 'Q10357458', 'Q1329680', 'Q891922', 'Q11108995', 'Q3816761', 'Q185583', 'Q195', 'Q625825', 'Q97371416', 'Q217446', 'Q1255306', 'Q5254978', 'Q1788872', 'Q13266', 'Q856330', 'Q13317', 'Q173265', 'Q3215980', 'Q215348', 'Q348229', 'Q129590051', 'Q756800', 'Q1795395', 'Q10513511'];
    for (const id of excluded) expect(ids.has(id)).toBe(false);
  });
  it('훼손된 위키데이터 설명은 싣지 않습니다', () => {
    const d = data.dishes.find((x) => x.id === 'Q3359952');
    expect(d?.countries).toEqual(['베네수엘라']);
    expect(d?.desc).toBe('');
    expect(d?.descEn ?? '').toBe('');
  });
  it('직접 적힌 나라를 앞세우고 넓은 상위 항목이나 뺀 항목의 나라는 물려받지 않습니다', () => {
    const countries = new Map(data.dishes.map((d) => [d.id, d.countries]));
    // 러시아와 우크라이나 요리로 적힌 호박 죽 아래에 있지만 원산지가 한국인 호박죽
    expect(countries.get('Q847245')).toEqual(['한국']);
    // 프랑스를 비롯한 여러 나라 요리로 적힌 팬케이크 아래의 도라야키와 10원빵
    expect(countries.get('Q1051482')).not.toContain('프랑스');
    expect(countries.get('Q119496294')).not.toContain('프랑스');
    // 사전에서 뺀 사탕 아래의 옥춘당
    expect(countries.get('Q28701751')).toEqual(['한국']);
    // 이탈리아 요리로 적힌 피자 아래에 있지만 원산지가 캐나다인 하와이안 피자
    expect(countries.get('Q590076')).toEqual(['캐나다']);
  });
  it('한국 요리의 하위 분류인 대한민국 요리와 조선민주주의인민공화국 요리로 적힌 항목도 한국으로 받습니다', () => {
    const countries = new Map(data.dishes.map((d) => [d.id, d.countries]));
    // 대한민국 요리로 적힌 황남빵, 치즈닭갈비와 그 일부로 적힌 삼겹살구이, 치킨마요덮밥, 쫀득이, 조선민주주의인민공화국 요리로 적힌 혼돈, 닭곰
    for (const id of ['Q484528', 'Q99198023', 'Q1338822', 'Q122808444', 'Q124333670', 'Q55736051', 'Q140164594']) expect(countries.get(id)).toEqual(['한국']);
    // 대한민국 요리로 적힌 라면 아래의 볶음라면
    expect(countries.get('Q138528332')).toEqual(['한국']);
    // 대한민국 요리와 아일랜드 요리와 미국 요리로 함께 적힌 크로플
    expect(countries.get('Q109558070')).toEqual(['한국', '아일랜드', '미국']);
  });
  it('나라 속성이 비어 있는 아일랜드 요리와 하위 분류가 있는 오스트레일리아 요리를 받습니다', () => {
    const countries = new Map(data.dishes.map((d) => [d.id, d.countries]));
    // 향토 음식으로 적힌 아일랜드 요리 Q1068545 로 적힌 아이리시 스튜, 칼 캬넌, 박스티
    for (const id of ['Q755730', 'Q1107669', 'Q2601887']) expect(countries.get(id)).toEqual(['아일랜드']);
    // 오스트레일리아 요리와 뉴질랜드 요리로 함께 적힌 파블로바와 앤잭 비스킷
    for (const id of ['Q1419824', 'Q2560689']) expect(countries.get(id)).toEqual(['오스트레일리아', '뉴질랜드']);
    // 새 나라 요리로 직접 적혀 나라가 바뀐 루누미리스
    expect(countries.get('Q6704473')).toEqual(['스리랑카']);
  });
  it('그 요리가 아닌 위키데이터 사진과 훼손된 영어 설명은 싣지 않습니다', () => {
    const dishes = data.dishes as Dish[];
    // 임시 계정이 사진과 영어 설명을 바꿔 놓은 하우카르들
    const hakarl = dishes.find((x) => x.id === 'Q1703796');
    expect(hakarl?.countries).toEqual(['아이슬란드']);
    expect(hakarl?.image).toBeUndefined();
    expect(hakarl?.descEn ?? '').toBe('');
    // 다른 카메룬 요리인 코키 사진이 적힌 콘드레
    const kondreh = dishes.find((x) => x.id === 'Q56311538');
    expect(kondreh?.countries).toEqual(['카메룬']);
    expect(kondreh?.image).toBeUndefined();
  });
  it('언어 표시가 붙은 CC0 사진과 한국판 사진도 씁니다', () => {
    const image = (id: string) => (data.dishes as Dish[]).find((x) => x.id === id)?.image;
    // 김밥과 떡국
    expect(image('Q495360')?.license).toBe('CC0');
    expect(image('Q495360')?.licenseUrl).toMatch(/\/deed\.en$/);
    expect(image('Q685352')?.license).toBe('CC BY-SA 2.0 kr');
  });
  it('동음이의어 문서 분류와 훼손된 영어 이름은 싣지 않습니다', () => {
    const vaho = data.dishes.find((x) => x.id === 'Q7908657');
    expect(vaho?.countries).toEqual(['니카라과']);
    expect(vaho?.kinds).not.toContain('위키미디어 동음이의어 문서');
    expect(vaho?.desc).toBe('');
    const encebollado = data.dishes.find((x) => x.id === 'Q3053734');
    expect(encebollado?.countries).toEqual(['에콰도르']);
    expect(encebollado?.en).toBe('');
    expect(encebollado?.descEn ?? '').toBe('');
  });

  it('다른 요리 이름으로 잘못 적힌 한국어 이름은 확인한 이름으로 싣고 이름 순서를 지킵니다', () => {
    // 위키데이터 한국어 이름은 피로슈키지만 영어 pierogi, 폴란드어 pierogi gotowane 이고 한국어 위키백과 문서 제목은 피에로기입니다
    const pierogi = data.dishes.find((x) => x.id === 'Q697800');
    expect(pierogi?.name).toBe('피에로기');
    expect(pierogi?.en).toBe('pierogi');
    expect(pierogi?.wiki).toBe('https://ko.wikipedia.org/wiki/' + encodeURIComponent('피에로기'));
    expect(data.dishes.find((x) => x.id === 'Q11838743')?.name).toBe('피로조크');
    expect(data.dishes.some((x) => x.name === '피로슈키')).toBe(false);
    const names = data.dishes.map((x) => x.name);
    for (let i = 1; i < names.length; i++) expect(names[i - 1].localeCompare(names[i], 'ko')).toBeLessThanOrEqual(0);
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
  it('나라 고르기는 지역별로 묶고 지역이 없는 나라는 맨 뒤에 둡니다', () => {
    const source = { name: '', url: '', license: 'CC0 1.0', fetchedAt: 'x', rule: '' };
    const list = [
      { ...d, countries: ['한국', '프랑스'] },
      { ...d, id: 'Q2', countries: ['일본', '모름'] },
      { ...d, id: 'Q3', countries: ['독일'] },
    ];
    const countries = [
      { name: '한국', cuisine: 'Q647500', region: '동아시아' },
      { name: '프랑스', cuisine: 'Q6661', region: '서유럽' },
      { name: '일본', cuisine: 'Q234138', region: '동아시아' },
      { name: '독일', cuisine: 'Q47629', region: '서유럽' },
      { name: '중국', cuisine: 'Q10876842', region: '동아시아' },
    ];
    expect(countryGroups({ source: { ...source, countries }, dishes: list })).toEqual([
      { region: '동아시아', names: ['한국', '일본'] },
      { region: '서유럽', names: ['프랑스', '독일'] },
      { region: '', names: ['모름'] },
    ]);
    // 지역이 없는 예전 자료는 묶지 않습니다
    expect(countryGroups({ source, dishes: list })).toEqual([{ region: '', names: ['독일', '모름', '일본', '프랑스', '한국'] }]);
  });
  it('잘못된 자료는 받지 않습니다', () => {
    expect(isDishData({ source: { fetchedAt: 'x', license: 'CC0 1.0' }, dishes: [{ ...d, id: 'x' }] })).toBe(false);
    expect(isDishData({ source: { fetchedAt: 'x', license: 'CC0 1.0' }, dishes: [{ ...d, image: { url: 'http://a', page: 'https://b', author: 'a', license: 'CC0', licenseUrl: 'https://c' } }] })).toBe(false);
    expect(isDishData({ source: { fetchedAt: 'x', license: 'CC0 1.0' }, dishes: [{ ...d, countries: '일본' }] })).toBe(false);
    expect(isDishData({ source: { fetchedAt: 'x', license: 'CC0 1.0', countries: [{ name: '일본', cuisine: 'x' }] }, dishes: [d] })).toBe(false);
    expect(isDishData({ source: { fetchedAt: 'x', license: 'CC0 1.0', countries: [{ name: '일본', cuisine: 'Q234138', region: '' }] }, dishes: [d] })).toBe(false);
    expect(isDishData({ source: { fetchedAt: 'x', license: 'CC0 1.0', countries: [{ name: '일본', cuisine: 'Q234138', region: '동아시아' }] }, dishes: [d] })).toBe(true);
    // 나라가 없는 예전 자료도 받습니다
    expect(isDishData({ source: { fetchedAt: 'x', license: 'CC0 1.0' }, dishes: [d] })).toBe(true);
  });
});

it('언어 표시는 허용하지만 조건과 주소가 다르면 거릅니다', () => {
  const kr = 'https://creativecommons.org/licenses/by-sa/2.0/kr/deed.en';
  expect(acceptedCC('CC BY-SA 2.0 kr', kr)).toBe(true);
  expect(acceptedCC('CC BY 2.0', kr)).toBe(false);
  expect(acceptedCC('CC0', kr)).toBe(false);
  expect(acceptedCC('CC0', 'https://creativecommons.org/publicdomain/zero/1.0/deed.en')).toBe(true);
  expect(acceptedCC('CC0', 'https://creativecommons.org.example/publicdomain/zero/1.0/')).toBe(false);
  expect(acceptedCC('CC BY-NC 4.0', 'https://creativecommons.org/licenses/by-nc/4.0/')).toBe(false);
});
