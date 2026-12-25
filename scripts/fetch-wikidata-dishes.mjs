import { acceptedCC } from './photo-license.mjs';
// 요리 사전 자료를 위키데이터에서 받아 public/data/dishes.json 으로 정리합니다.
// 항목 이름, 설명, 분류, 재료는 위키데이터 CC0 자료입니다. 위키백과 본문은 가져오지 않고 주소만 남깁니다.
// 사진은 위키미디어 공용에서 파일마다 이용 조건과 지은이가 확인될 때만 씁니다.
// 위키미디어 API는 짧은 시간에 요청이 몰리면 429로 막으므로 여러 항목을 한 요청에 묶고 사이에 쉽니다.
// 실행: node scripts/fetch-wikidata-dishes.mjs
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

const UA = 'CookingLabBuild/1.0 (educational static site)';
const outPath = new URL('../public/data/dishes.json', import.meta.url);
const pause = (s) => new Promise((ok) => setTimeout(ok, s * 1000));
const FOOD = 'Q2095';
const DISH = 'Q746549';
/**
 * 나라마다 위키데이터의 그 나라 요리 항목과 원산지로 쓰는 나라 항목입니다. ID는 영어 이름과 나라 속성으로 확인했습니다.
 * 러시아와 모로코 요리 항목은 나라 속성이 비어 있어 영어 이름 Russian cuisine, Moroccan cuisine 으로 확인했습니다. 아일랜드 요리 Q1068545 는 국가 요리가 아니라 향토 음식으로 적혀 있고 나라 속성이 비어 있어 영어 이름 Irish cuisine 과 원산지 아일랜드로 확인했습니다. 영국은 잉글랜드, 스코틀랜드, 웨일스, 북아일랜드가 원산지인 요리도 받습니다.
 * 팔레스타인은 팔레스타인국과 팔레스타인 지역이 원산지인 요리를 받습니다. 덴마크와 네덜란드는 그린란드나 아루바까지 아우르는 왕국 항목 Q756617, Q29999 가 아니라 나라 항목 Q35, Q55 를 원산지로 씁니다.
 * 원산지 질의는 한국만 음식 전체를 받고, 다른 나라는 와인, 올리브 품종, 농산물 같은 항목이 많아 요리 분류에 속하는 항목만 받습니다.
 * also 는 그 나라 요리의 하위 분류로 적힌 요리 항목입니다. 한국은 한국 요리 Q647500 의 하위 분류로 적힌 대한민국 요리 Q104414130 과 조선민주주의인민공화국 요리 Q30681835 도 받습니다. 원산지로 대한민국과 조선민주주의인민공화국을 모두 받는 것과 같은 기준입니다. 오스트레일리아는 오스트레일리아 요리 Q783010 의 하위 분류로 적힌 현대 오스트레일리아 요리 Q30325223 도 받습니다.
 * 나라는 한국어 이름이 한글로 적힌 요리가 5개 이상인 곳만 넣습니다. region 은 유엔 통계국 M49 지역 구분이고 대만은 M49 표에 따로 없어 중국과 같은 동아시아에 둡니다.
 * min 은 질의가 잘못됐을 때 알아채려는 최소 후보 수입니다.
 */
const COUNTRIES = [
  { name: '한국', region: '동아시아', cuisine: 'Q647500', also: ['Q104414130', 'Q30681835'], origin: ['Q884', 'Q423', 'Q18097'], originClass: FOOD, min: 300 },
  { name: '일본', region: '동아시아', cuisine: 'Q234138', origin: ['Q17'], originClass: DISH, min: 100 },
  { name: '중국', region: '동아시아', cuisine: 'Q10876842', origin: ['Q148', 'Q29520'], originClass: DISH, min: 100 },
  { name: '대만', region: '동아시아', cuisine: 'Q707908', origin: ['Q865'], originClass: DISH, min: 30 },
  { name: '몽골', region: '동아시아', cuisine: 'Q1156753', origin: ['Q711'], originClass: DISH, min: 3 },
  { name: '태국', region: '동남아시아', cuisine: 'Q841984', origin: ['Q869'], originClass: DISH, min: 20 },
  { name: '베트남', region: '동남아시아', cuisine: 'Q826059', origin: ['Q881'], originClass: DISH, min: 20 },
  { name: '인도네시아', region: '동남아시아', cuisine: 'Q787497', origin: ['Q252'], originClass: DISH, min: 50 },
  { name: '필리핀', region: '동남아시아', cuisine: 'Q1520796', origin: ['Q928'], originClass: DISH, min: 20 },
  { name: '말레이시아', region: '동남아시아', cuisine: 'Q772247', origin: ['Q833'], originClass: DISH, min: 20 },
  { name: '싱가포르', region: '동남아시아', cuisine: 'Q136726', origin: ['Q334'], originClass: DISH, min: 10 },
  { name: '라오스', region: '동남아시아', cuisine: 'Q1372774', origin: ['Q819'], originClass: DISH, min: 5 },
  { name: '미얀마', region: '동남아시아', cuisine: 'Q1187275', origin: ['Q836'], originClass: DISH, min: 5 },
  { name: '캄보디아', region: '동남아시아', cuisine: 'Q139430', origin: ['Q424'], originClass: DISH, min: 3 },
  { name: '인도', region: '남아시아', cuisine: 'Q192087', origin: ['Q668'], originClass: DISH, min: 30 },
  { name: '이란', region: '남아시아', cuisine: 'Q1342397', origin: ['Q794'], originClass: DISH, min: 30 },
  { name: '파키스탄', region: '남아시아', cuisine: 'Q1089120', origin: ['Q843'], originClass: DISH, min: 10 },
  { name: '아프가니스탄', region: '남아시아', cuisine: 'Q383096', origin: ['Q889'], originClass: DISH, min: 5 },
  { name: '네팔', region: '남아시아', cuisine: 'Q1194855', origin: ['Q837'], originClass: DISH, min: 3 },
  { name: '스리랑카', region: '남아시아', cuisine: 'Q2234037', origin: ['Q854'], originClass: DISH, min: 3 },
  { name: '우즈베키스탄', region: '중앙아시아', cuisine: 'Q1640414', origin: ['Q265'], originClass: DISH, min: 10 },
  { name: '카자흐스탄', region: '중앙아시아', cuisine: 'Q388672', origin: ['Q232'], originClass: DISH, min: 5 },
  { name: '키르기스스탄', region: '중앙아시아', cuisine: 'Q5361328', origin: ['Q813'], originClass: DISH, min: 5 },
  { name: '타지키스탄', region: '중앙아시아', cuisine: 'Q3006994', origin: ['Q863'], originClass: DISH, min: 3 },
  { name: '튀르키예', region: '서아시아', cuisine: 'Q654493', origin: ['Q43'], originClass: DISH, min: 60 },
  { name: '아르메니아', region: '서아시아', cuisine: 'Q684343', origin: ['Q399'], originClass: DISH, min: 20 },
  { name: '조지아', region: '서아시아', cuisine: 'Q1199026', origin: ['Q230'], originClass: DISH, min: 10 },
  { name: '아제르바이잔', region: '서아시아', cuisine: 'Q1996684', origin: ['Q227'], originClass: DISH, min: 10 },
  { name: '레바논', region: '서아시아', cuisine: 'Q929239', origin: ['Q822'], originClass: DISH, min: 5 },
  { name: '시리아', region: '서아시아', cuisine: 'Q4119264', origin: ['Q858'], originClass: DISH, min: 5 },
  { name: '팔레스타인', region: '서아시아', cuisine: 'Q1154594', origin: ['Q219060', 'Q23792'], originClass: DISH, min: 5 },
  { name: '키프로스', region: '서아시아', cuisine: 'Q245932', origin: ['Q229'], originClass: DISH, min: 5 },
  { name: '예멘', region: '서아시아', cuisine: 'Q1324604', origin: ['Q805'], originClass: DISH, min: 3 },
  { name: '이스라엘', region: '서아시아', cuisine: 'Q62458', origin: ['Q801'], originClass: DISH, min: 3 },
  { name: '이라크', region: '서아시아', cuisine: 'Q1036498', origin: ['Q796'], originClass: DISH, min: 3 },
  { name: '요르단', region: '서아시아', cuisine: 'Q2915172', origin: ['Q810'], originClass: DISH, min: 3 },
  { name: '이탈리아', region: '남유럽', cuisine: 'Q192786', origin: ['Q38'], originClass: DISH, min: 100 },
  { name: '스페인', region: '남유럽', cuisine: 'Q622512', origin: ['Q29'], originClass: DISH, min: 30 },
  { name: '포르투갈', region: '남유럽', cuisine: 'Q180817', origin: ['Q45'], originClass: DISH, min: 30 },
  { name: '그리스', region: '남유럽', cuisine: 'Q744027', origin: ['Q41'], originClass: DISH, min: 20 },
  { name: '세르비아', region: '남유럽', cuisine: 'Q1199030', origin: ['Q403'], originClass: DISH, min: 5 },
  { name: '알바니아', region: '남유럽', cuisine: 'Q1199173', origin: ['Q222'], originClass: DISH, min: 3 },
  { name: '북마케도니아', region: '남유럽', cuisine: 'Q1199032', origin: ['Q221'], originClass: DISH, min: 3 },
  { name: '슬로베니아', region: '남유럽', cuisine: 'Q3277325', origin: ['Q215'], originClass: DISH, min: 3 },
  { name: '크로아티아', region: '남유럽', cuisine: 'Q1789628', origin: ['Q224'], originClass: DISH, min: 3 },
  { name: '프랑스', region: '서유럽', cuisine: 'Q6661', origin: ['Q142'], originClass: DISH, min: 50 },
  { name: '독일', region: '서유럽', cuisine: 'Q47629', origin: ['Q183'], originClass: DISH, min: 30 },
  { name: '오스트리아', region: '서유럽', cuisine: 'Q42029', origin: ['Q40'], originClass: DISH, min: 40 },
  { name: '스위스', region: '서유럽', cuisine: 'Q13497', origin: ['Q39'], originClass: DISH, min: 15 },
  { name: '벨기에', region: '서유럽', cuisine: 'Q792312', origin: ['Q31'], originClass: DISH, min: 10 },
  { name: '네덜란드', region: '서유럽', cuisine: 'Q1988266', origin: ['Q55'], originClass: DISH, min: 10 },
  { name: '영국', region: '북유럽', cuisine: 'Q918277', origin: ['Q145', 'Q21', 'Q22', 'Q25', 'Q26'], originClass: DISH, min: 80 },
  { name: '스웨덴', region: '북유럽', cuisine: 'Q35623', origin: ['Q34'], originClass: DISH, min: 20 },
  { name: '핀란드', region: '북유럽', cuisine: 'Q40606', origin: ['Q33'], originClass: DISH, min: 15 },
  { name: '노르웨이', region: '북유럽', cuisine: 'Q1196234', origin: ['Q20'], originClass: DISH, min: 5 },
  { name: '덴마크', region: '북유럽', cuisine: 'Q1196267', origin: ['Q35'], originClass: DISH, min: 5 },
  { name: '리투아니아', region: '북유럽', cuisine: 'Q19360432', origin: ['Q37'], originClass: DISH, min: 10 },
  { name: '에스토니아', region: '북유럽', cuisine: 'Q1069518', origin: ['Q191'], originClass: DISH, min: 5 },
  { name: '아일랜드', region: '북유럽', cuisine: 'Q1068545', origin: ['Q27'], originClass: DISH, min: 5 },
  { name: '라트비아', region: '북유럽', cuisine: 'Q1193132', origin: ['Q211'], originClass: DISH, min: 3 },
  { name: '아이슬란드', region: '북유럽', cuisine: 'Q492236', origin: ['Q189'], originClass: DISH, min: 3 },
  { name: '폴란드', region: '동유럽', cuisine: 'Q756020', origin: ['Q36'], originClass: DISH, min: 60 },
  { name: '헝가리', region: '동유럽', cuisine: 'Q264327', origin: ['Q28'], originClass: DISH, min: 15 },
  { name: '우크라이나', region: '동유럽', cuisine: 'Q1503789', origin: ['Q212'], originClass: DISH, min: 60 },
  { name: '벨라루스', region: '동유럽', cuisine: 'Q1850480', origin: ['Q184'], originClass: DISH, min: 25 },
  { name: '러시아', region: '동유럽', cuisine: 'Q12505', origin: ['Q159'], originClass: DISH, min: 80 },
  { name: '체코', region: '동유럽', cuisine: 'Q871595', origin: ['Q213'], originClass: DISH, min: 15 },
  { name: '루마니아', region: '동유럽', cuisine: 'Q265309', origin: ['Q218'], originClass: DISH, min: 10 },
  { name: '불가리아', region: '동유럽', cuisine: 'Q387580', origin: ['Q219'], originClass: DISH, min: 10 },
  { name: '슬로바키아', region: '동유럽', cuisine: 'Q954489', origin: ['Q214'], originClass: DISH, min: 5 },
  { name: '몰도바', region: '동유럽', cuisine: 'Q1551510', origin: ['Q217'], originClass: DISH, min: 3 },
  { name: '미국', region: '북아메리카', cuisine: 'Q40578', origin: ['Q30'], originClass: DISH, min: 150 },
  { name: '캐나다', region: '북아메리카', cuisine: 'Q1324207', origin: ['Q16'], originClass: DISH, min: 20 },
  { name: '멕시코', region: '라틴아메리카와 카리브', cuisine: 'Q207965', origin: ['Q96'], originClass: DISH, min: 30 },
  { name: '브라질', region: '라틴아메리카와 카리브', cuisine: 'Q614394', origin: ['Q155'], originClass: DISH, min: 80 },
  { name: '페루', region: '라틴아메리카와 카리브', cuisine: 'Q749847', origin: ['Q419'], originClass: DISH, min: 20 },
  { name: '칠레', region: '라틴아메리카와 카리브', cuisine: 'Q1145205', origin: ['Q298'], originClass: DISH, min: 15 },
  { name: '아르헨티나', region: '라틴아메리카와 카리브', cuisine: 'Q579500', origin: ['Q414'], originClass: DISH, min: 10 },
  { name: '콜롬비아', region: '라틴아메리카와 카리브', cuisine: 'Q909057', origin: ['Q739'], originClass: DISH, min: 5 },
  { name: '베네수엘라', region: '라틴아메리카와 카리브', cuisine: 'Q1149423', origin: ['Q717'], originClass: DISH, min: 5 },
  { name: '볼리비아', region: '라틴아메리카와 카리브', cuisine: 'Q3006895', origin: ['Q750'], originClass: DISH, min: 3 },
  { name: '파라과이', region: '라틴아메리카와 카리브', cuisine: 'Q3006970', origin: ['Q733'], originClass: DISH, min: 3 },
  { name: '우루과이', region: '라틴아메리카와 카리브', cuisine: 'Q1071405', origin: ['Q77'], originClass: DISH, min: 3 },
  { name: '에콰도르', region: '라틴아메리카와 카리브', cuisine: 'Q3007011', origin: ['Q736'], originClass: DISH, min: 3 },
  { name: '자메이카', region: '라틴아메리카와 카리브', cuisine: 'Q16821205', origin: ['Q766'], originClass: DISH, min: 3 },
  { name: '니카라과', region: '라틴아메리카와 카리브', cuisine: 'Q7024467', origin: ['Q811'], originClass: DISH, min: 3 },
  { name: '이집트', region: '북아프리카', cuisine: 'Q1346230', origin: ['Q79'], originClass: DISH, min: 20 },
  { name: '모로코', region: '북아프리카', cuisine: 'Q1150262', origin: ['Q1028'], originClass: DISH, min: 5 },
  { name: '알제리', region: '북아프리카', cuisine: 'Q3006881', origin: ['Q262'], originClass: DISH, min: 5 },
  { name: '튀니지', region: '북아프리카', cuisine: 'Q1328433', origin: ['Q948'], originClass: DISH, min: 5 },
  { name: '리비아', region: '북아프리카', cuisine: 'Q16147806', origin: ['Q1016'], originClass: DISH, min: 3 },
  { name: '나이지리아', region: '사하라 이남 아프리카', cuisine: 'Q7033037', origin: ['Q1033'], originClass: DISH, min: 5 },
  { name: '에티오피아', region: '사하라 이남 아프리카', cuisine: 'Q257508', origin: ['Q115'], originClass: DISH, min: 5 },
  { name: '남아프리카 공화국', region: '사하라 이남 아프리카', cuisine: 'Q1196175', origin: ['Q258'], originClass: DISH, min: 3 },
  { name: '가나', region: '사하라 이남 아프리카', cuisine: 'Q1072146', origin: ['Q117'], originClass: DISH, min: 3 },
  { name: '에리트레아', region: '사하라 이남 아프리카', cuisine: 'Q846275', origin: ['Q986'], originClass: DISH, min: 3 },
  { name: '카메룬', region: '사하라 이남 아프리카', cuisine: 'Q1072133', origin: ['Q1009'], originClass: DISH, min: 3 },
  { name: '세네갈', region: '사하라 이남 아프리카', cuisine: 'Q1148243', origin: ['Q1041'], originClass: DISH, min: 3 },
  { name: '오스트레일리아', region: '오스트레일리아와 뉴질랜드', cuisine: 'Q783010', also: ['Q30325223'], origin: ['Q408'], originClass: DISH, min: 3 },
  { name: '뉴질랜드', region: '오스트레일리아와 뉴질랜드', cuisine: 'Q4115061', origin: ['Q664'], originClass: DISH, min: 3 },
];
const cuisinesOf = (c) => [c.cuisine, ...(c.also ?? [])];
// 요리 항목마다 이 사전의 나라 이름입니다
const byCuisine = new Map(COUNTRIES.flatMap((c) => cuisinesOf(c).map((x) => [x, c.name])));
// 분류로 보여 줄 필요가 없는 넓은 분류와 나라 요리 항목. 나라는 따로 보여 줍니다
// 여러 주제를 다루는 위키미디어 글 Q21484471 과 지리학적인 지역의 특성 Q74817647 과 위키미디어 동음이의어 문서 Q4167410 은 문서 성격을 적는 관리용 분류라 보여 주지 않습니다. 니카라과 요리 바오는 요리 항목에 동음이의어 문서 분류가 함께 적혀 있습니다
const GENERIC = new Set(['Q2095', 'Q746549', 'Q19861951', 'Q8195619', 'Q21484471', 'Q74817647', 'Q4167410', ...byCuisine.keys()]);
// 음식점, 상표는 사전에 넣지 않습니다
const NOT_DISH = new Set(['Q11707', 'Q41796336', 'Q431289', 'Q16323605', 'Q167270', 'Q2519914']);
// 제조사나 상표 정보가 비어 있어 걸러지지 않는 상품 이름입니다. 사람이 확인해 뺐습니다
// 뉴면 Q16162787 은 빙그레가 팔던 라면, 불낙볶음면 Q16726459 는 팔도가 만들던 라면입니다
const PRODUCTS = new Set(['Q13577382', 'Q12599371', 'Q871311', 'Q525586', 'Q16162787', 'Q16726459']);
// 위키데이터에 한 나라 요리로 적혀 있지만 요리가 아니거나 그 나라 요리로 보기 어려워 사람이 확인해 뺀 항목입니다
const EXCLUDED = new Map([
  // 요리가 아닌 곡물, 채소, 견과, 가루, 녹말, 기름, 설탕, 향신료, 허브, 고기 같은 재료
  ['Q15645384', '밀'],
  ['Q7540', '가지'],
  ['Q578307', '헤이즐넛'],
  ['Q10286140', '콘밀'],
  ['Q28165', '계피'],
  ['Q208021', '호두'],
  ['Q83124', '카사바'],
  ['Q10261845', '카사바 가루'],
  ['Q57271754', '카사바 녹말'],
  ['Q873761', '타피오카'],
  ['Q231458', '팜유'],
  ['Q495857', '시어버터'],
  ['Q743144', '야자심'],
  ['Q10357458', '파넬라'],
  ['Q1329680', '초콜릿 칩'],
  ['Q3215980', '백리향'],
  ['Q756800', '화자오'],
  ['Q1795395', '캥거루고기'],
  // 음식이 아닌 항목. 마테를 마시는 빨대와 분류에 치킨 너겟이 잘못 적힌 1963년 군사작전입니다
  ['Q891922', '봄비야'],
  ['Q11108995', '싸러이 사원 습격'],
  // 만화 속 음식
  ['Q3816761', '게살버거'],
  // 여러 나라에서 두루 먹는 과자, 유제품, 간식 분류인데 한 나라 요리로만 적힌 항목
  ['Q185583', '사탕'],
  ['Q195', '초콜릿'],
  ['Q625825', '커스터드'],
  ['Q97371416', '스프링클'],
  ['Q217446', '막대사탕'],
  ['Q1255306', '드라제'],
  ['Q5254978', '박하사탕'],
  ['Q1788872', '진해정'],
  ['Q13266', '쿠키'],
  ['Q856330', '크래커'],
  ['Q13317', '요구르트'],
  ['Q173265', '감자칩'],
  ['Q215348', '치즈케이크'],
  // 한 가지 음식이나 음료가 아니라 그 나라의 맥주나 피자나 유제품을 두루 다루는 글
  ['Q348229', '벨기에의 맥주'],
  ['Q129590051', '북한의 피자'],
  ['Q10513511', '몽골의 유제품'],
]);
// 위키데이터 설명이 요리와 관계없는 글로 훼손돼 있거나 요리와 다른 낱말로 잘못 적혀 있어 사람이 확인하고 그 언어 설명을 싣지 않는 항목입니다. 위키데이터에서 고쳐지면 지웁니다
// 파베욘과 하우카르들은 영어 설명이 훼손돼 있고 엔세보야도는 영어 설명이 다른 낱말인 Enrollado 로 적혀 있습니다
const HIDDEN_DESC = new Map([['Q3359952', 'en'], ['Q3053734', 'en'], ['Q1703796', 'en']]);
// 위키데이터 이름 자리에 요리 이름이 아닌 문장이 잘못 적혀 있어 사람이 확인하고 그 언어 이름을 싣지 않는 항목입니다. 위키데이터에서 고쳐지면 지웁니다
// 엔세보야도는 영어 이름 자리에 과야킬에서 생겨났다는 스페인어 문장이 적혀 있습니다
const HIDDEN_LABEL = new Map([['Q3053734', 'en']]);
// 위키데이터 한국어 이름이 다른 요리의 이름으로 잘못 적혀 있어 사람이 확인하고 바꿔 싣는 한국어 이름입니다. 위키데이터에서 고쳐지면 지웁니다
// Q697800 은 영어 이름 pierogi, 폴란드어 이름 pierogi gotowane 인 동유럽식 만두인데 한국어 이름이 러시아 빵 피로시키의 다른 표기인 피로슈키로 적혀 있습니다.
// 이 항목에 이어진 한국어 위키백과 문서 제목 피에로기를 씁니다. 그 문서 첫 문장은 "피에로기(pierogi)는 동유럽식 덤플링이다." 입니다.
// 2026-12-25 에 위키데이터 API wbgetentities(ids=Q697800, 언어 en ko pl ru)와 한국어 위키백과 문서로 확인했습니다. 피로시키는 이 사전에 Q11838743 피로조크로 따로 있습니다
const FIXED_LABEL = new Map([['Q697800', '피에로기']]);
// 위키데이터 사진이 그 요리가 아닌 파일로 적혀 있어 사람이 확인하고 싣지 않는 사진입니다. 위키데이터에서 고쳐지면 지웁니다
// 하우카르들은 2026-12-08 에 임시 계정이 사진을 64x32 크기의 관계없는 그림으로 바꾸고 영어 설명을 oi 로 바꿨습니다
// 콘드레의 사진은 위키미디어 공용과 영어 위키백과에서 다른 카메룬 요리인 코키 사진으로 쓰는 파일입니다
const HIDDEN_PHOTO = new Map([
  ['Q1703796', 'File:Brazils cape 20260524 105118 899.png'],
  ['Q56311538', 'File:Koki banane poyo.jpg'],
]);

async function request(url, init = {}) {
  for (let attempt = 1; attempt <= 8; attempt++) {
    let r;
    try {
      r = await fetch(url, { ...init, headers: { 'User-Agent': UA, ...init.headers }, signal: AbortSignal.timeout(70000) });
    } catch (e) {
      console.log(`연결 오류 ${e.message}, ${10 * attempt}초 뒤 다시 요청합니다`);
      await pause(10 * attempt);
      continue;
    }
    if (r.status === 429 || r.status >= 500) {
      const wait = Math.min(180, Number(r.headers.get('retry-after')) || 30 * attempt);
      console.log(`응답 ${r.status}, ${wait}초 뒤 다시 요청합니다`);
      await pause(wait);
      continue;
    }
    if (!r.ok) throw Error('HTTP ' + r.status + ' ' + url.slice(0, 80));
    try {
      return await r.json();
    } catch (e) {
      console.log(`응답이 중간에 끊겼습니다 ${e.message}, 다시 요청합니다`);
      await pause(10 * attempt);
    }
  }
  throw Error('요청 제한이 풀리지 않았습니다. 나중에 다시 실행해 주세요.');
}

const sparqlRows = async (query) => {
  const j = await request('https://query.wikidata.org/sparql', {
    method: 'POST',
    headers: { Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ query, format: 'json' }),
  });
  await pause(1.5);
  return j.results.bindings;
};
const sparql = async (query) => (await sparqlRows(query)).map((b) => b.item.value.split('/').pop());
const api = async (host, params) => {
  const j = await request(`https://${host}/w/api.php?` + new URLSearchParams({ format: 'json', formatversion: '2', ...params }));
  if (j.error) throw Error(JSON.stringify(j.error));
  await pause(1);
  return j;
};
const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const plain = (s) =>
  (s || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(+n, 0x10ffff)))
    .replace(/\s+/g, ' ')
    .trim();
// 이 사이트는 가운데점을 쓰지 않으므로 위키데이터 이름의 가운데점은 쉼표로 바꿉니다
const tidy = (s) => (s || '').replace(/\s*[·ㆍ・]\s*/g, ', ').trim();
// 한국어 이름 자리에 이탈리아어나 일본어 이름을 그대로 넣은 항목이 있어 한글이 들어 있는 이름만 한국어 이름으로 봅니다
const HANGUL = /[\uAC00-\uD7A3]/;
const korean = (s) => (HANGUL.test(s || '') ? s : '');
// 목록 문서나 동음이의어 문서에 붙는 위키 관리용 설명이 요리 항목에 잘못 붙은 경우가 있어 설명으로 쓰지 않습니다
const META_DESC = /^(위키미디어|위키백과) (목록 항목|동음이의어 문서|분류)$/;
const values = (e, p) =>
  (e.claims?.[p] || [])
    .filter((s) => s.rank !== 'deprecated' && s.mainsnak?.datavalue)
    .sort((a, b) => Number(b.rank === 'preferred') - Number(a.rank === 'preferred'))
    .map((s) => s.mainsnak.datavalue.value.id || s.mainsnak.datavalue.value);

// 1. 나라마다 후보를 모읍니다: 요리 분류가 그 나라 요리이거나 그 일부인 항목, 원산지가 그 나라인 음식이나 요리, 그 나라 요리 항목의 하위 항목
//    한국어 이름이 없는 항목은 사전에 넣지 않으므로 질의에서 미리 거릅니다
//    나라는 3단계에서 항목에 직접 적힌 요리 분류, 일부, 원산지로 정하고, 직접 적힌 나라가 없는 하위 항목만 상위 항목의 나라를 물려받습니다.
//    상위 항목은 두 나라 이하의 요리로 적혀 있고 EXCLUDED에 없어야 합니다. 나라 수는 위키데이터의 국가 요리 항목과 이 사전의 나라 요리 항목으로 세고, 한국 요리와 대한민국 요리처럼 이 사전의 한 나라에 묶인 요리 항목은 한 나라로 셉니다.
//    팬케이크나 파이처럼 셋 이상의 나라 요리로 적힌 넓은 항목 아래의 도라야키에 그 나라들이 모두 붙지 않게 하려는 것입니다.
//    직접 적힌 나라를 앞세우므로 러시아와 우크라이나 요리로 적힌 호박 죽 아래의 호박죽은 원산지대로 한국만, 스페인과 포르투갈 요리로 적힌 엠부티도 아래의 페퍼로니는 미국만 붙습니다.
//    이 사전에 넣은 나라만 세지 않고 모든 국가 요리를 세므로 나라를 넣고 빼도 다른 나라 항목이 바뀌지 않습니다
const KO = '?item rdfs:label ?kl . FILTER(LANG(?kl) = "ko")';
const qid = (b, key = 'item') => b[key].value.split('/').pop();
const queried = new Set();
const children = [];
for (const c of COUNTRIES) {
  const cs = cuisinesOf(c).map((x) => 'wd:' + x).join(' ');
  const direct = new Set([
    ...(await sparql(`SELECT DISTINCT ?item WHERE { VALUES ?c { ${cs} } ?item wdt:P2012 ?c . ${KO} }`)),
    ...(await sparql(`SELECT DISTINCT ?item WHERE { VALUES ?c { ${cs} } ?item wdt:P361 ?c . ${KO} }`)),
    ...(await sparql(`SELECT DISTINCT ?item WHERE {
      VALUES ?country { ${c.origin.map((x) => 'wd:' + x).join(' ')} }
      ?item wdt:P495 ?country . ?item wdt:P31|wdt:P279 ?cls . ?cls wdt:P279* wd:${c.originClass} .
      hint:Prior hint:gearing "forward" . ${KO}
    }`)),
  ]);
  const sub = (await sparqlRows(`SELECT DISTINCT ?x ?item WHERE { VALUES ?c { ${cs} } ?x wdt:P2012 ?c . ?item wdt:P279|wdt:P31 ?x . ${KO} }`)).map((b) => [qid(b), qid(b, 'x'), c.name]);
  children.push(...sub);
  const total = new Set([...direct, ...sub.map(([id]) => id)]).size;
  console.log(c.name, '후보', total);
  if (total < c.min) throw Error(`${c.name} 후보가 너무 적습니다. 질의를 확인해 주세요.`);
  for (const id of direct) queried.add(id);
}
const NATIONAL = 'Q1968435';
const parentCuisines = new Map();
for (const ids of chunks([...new Set(children.map(([, parent]) => parent))], 300)) {
  const rows = await sparqlRows(`SELECT ?x ?c ?national WHERE {
    VALUES ?x { ${ids.map((x) => 'wd:' + x).join(' ')} } ?x wdt:P2012 ?c . BIND(EXISTS { ?c wdt:P31 wd:${NATIONAL} } AS ?national)
  }`);
  for (const b of rows) {
    const x = qid(b, 'x');
    const c = qid(b, 'c');
    if (b.national.value === 'true' || byCuisine.has(c)) parentCuisines.set(x, new Set([...(parentCuisines.get(x) ?? []), byCuisine.get(c) ?? c]));
  }
}
const BROAD = 3;
const inherited = new Map();
for (const [id, parent, name] of children) {
  if (EXCLUDED.has(parent) || (parentCuisines.get(parent)?.size ?? 0) >= BROAD) continue;
  inherited.set(id, new Set([...(inherited.get(id) ?? []), name]));
}
const candidates = new Set([...queried, ...inherited.keys()]);
console.log('후보', candidates.size);

// 2. 음식 분류에 속하는지 확인합니다. 음식점처럼 요리 분류만 그 나라 요리인 항목을 뺍니다
const food = new Set();
for (const ids of chunks([...candidates], 60)) {
  const q = `SELECT DISTINCT ?item WHERE { VALUES ?item { ${ids.map((x) => 'wd:' + x).join(' ')} } ?item wdt:P31|wdt:P279 ?c . ?c wdt:P279* wd:${FOOD} . hint:Prior hint:gearing "forward" . }`;
  for (const id of await sparql(q)) food.add(id);
}
console.log('음식', food.size);

// 3. 항목 내용을 받습니다
const entities = {};
for (const ids of chunks([...food], 50)) {
  const j = await api('www.wikidata.org', { action: 'wbgetentities', ids: ids.join('|'), props: 'labels|descriptions|claims|sitelinks', languages: 'ko|en', sitefilter: 'kowiki' });
  Object.assign(entities, j.entities);
}
// 나라를 정합니다. 질의 서비스가 늦게 반영돼 직접 적힌 나라가 그 사이 지워진 항목은 나라가 비므로 넣지 않습니다
const byOrigin = new Map(COUNTRIES.flatMap((c) => c.origin.map((o) => [o, c.name])));
const countryOf = new Map();
for (const e of Object.values(entities)) {
  const own = new Set([...[...values(e, 'P2012'), ...values(e, 'P361')].map((x) => byCuisine.get(x)), ...values(e, 'P495').map((x) => byOrigin.get(x))].filter(Boolean));
  const set = own.size ? own : (inherited.get(e.id) ?? new Set());
  countryOf.set(e.id, COUNTRIES.map((c) => c.name).filter((n) => set.has(n)));
}
const dishes = Object.values(entities).filter(
  (e) =>
    countryOf.get(e.id).length > 0 &&
    korean(e.labels?.ko?.value) &&
    !PRODUCTS.has(e.id) &&
    !EXCLUDED.has(e.id) &&
    !values(e, 'P176').length && // 제조사
    !values(e, 'P1716').length && // 상표
    !values(e, 'P127').length && // 소유자
    !values(e, 'P856').length && // 공식 누리집
    !values(e, 'P31').some((t) => NOT_DISH.has(t)),
);
console.log('사전 항목', dishes.length);

// 4. 분류와 재료 이름을 한국어로 받습니다. 이름만 필요하므로 질의 하나에 여러 항목을 묶어 요청 수를 줄입니다
//    학술 논문 항목은 위키데이터 질의 서비스의 기본 자료에 없어 이름이 비므로, 논문을 재료로 잘못 적은 경우는 재료에서 빠집니다
const refIds = new Set(dishes.flatMap((e) => [...values(e, 'P31'), ...values(e, 'P279'), ...values(e, 'P186')]).filter((x) => /^Q\d+$/.test(x)));
const labels = {};
for (const ids of chunks([...refIds], 400)) {
  const rows = await sparqlRows(`SELECT ?item ?ko ?en WHERE {
    VALUES ?item { ${ids.map((x) => 'wd:' + x).join(' ')} }
    OPTIONAL { ?item rdfs:label ?ko . FILTER(LANG(?ko) = "ko") }
    OPTIONAL { ?item rdfs:label ?en . FILTER(LANG(?en) = "en") }
  }`);
  for (const b of rows) labels[b.item.value.split('/').pop()] = { ko: b.ko?.value || '', en: b.en?.value || '' };
}

// 5. 사진의 이용 조건을 파일마다 확인합니다
//    사진 하나는 한 항목에만 씁니다. 여러 항목이 같은 사진을 쓰면 이전 자료에서 그 사진을 쓰던 항목에 그대로 두고, 그런 항목이 없으면 마지막 항목에 둡니다.
//    질의 결과의 순서는 실행마다 달라지므로 이전 자료를 앞세워 진주비빔밥과 육회비빔밥처럼 같은 사진을 쓰는 항목 사이를 사진이 오가지 않게 합니다
const old = existsSync(outPath) ? JSON.parse(readFileSync(outPath, 'utf8')) : null;
const fileTitle = (page) => decodeURIComponent(page.split('/wiki/')[1] ?? '').replaceAll('_', ' ');
const photoOwner = new Map((old?.dishes || []).filter((d) => d.image).map((d) => [fileTitle(d.image.page), d.id]));
const files = new Map();
for (const e of dishes) {
  const f = values(e, 'P18')[0];
  if (typeof f !== 'string') continue;
  const title = 'File:' + f.replaceAll('_', ' ');
  if (HIDDEN_PHOTO.get(e.id) === title) continue;
  // 처음 나온 사진은 이 항목에 두고, 이미 다른 항목에 둔 사진은 그 항목이 이전 자료의 주인이 아닐 때만 옮깁니다
  if (!files.has(title) || files.get(title) !== photoOwner.get(title)) files.set(title, e.id);
}
const images = {};
for (const titles of chunks([...files.keys()], 50)) {
  const j = await api('commons.wikimedia.org', { action: 'query', titles: titles.join('|'), prop: 'imageinfo', iiprop: 'url|extmetadata|mime', iiurlwidth: '320', redirects: '1' });
  const back = new Map([...(j.query.normalized || []), ...(j.query.redirects || [])].map((x) => [x.to, x.from]));
  for (const page of j.query.pages) {
    const title = back.get(page.title) || page.title;
    const id = files.get(title) || files.get(back.get(title));
    const info = page.imageinfo?.[0];
    const meta = info?.extmetadata;
    if (!id || !info || !meta || !['image/jpeg', 'image/png', 'image/webp'].includes(info.mime) || !info.thumburl || !info.descriptionurl) continue;
    const license = plain(meta.LicenseShortName?.value);
    const author = plain(meta.Artist?.value);
    const licenseUrl = (meta.LicenseUrl?.value || '').replace(/^http:/, 'https:');
    if (!author || !license || meta.Restrictions?.value) continue;
    const cc = acceptedCC(license, licenseUrl);
    const pd = license === 'Public domain' && meta.Copyrighted?.value === 'False';
    if (!cc && !pd) continue;
    // 추적용 꼬리표를 떼고 위키미디어의 기본 파일 주소로 씁니다
    const url = info.thumburl.split('?')[0].replace(/^https:\/\/thumb\.wikimedia\.org\//, 'https://upload.wikimedia.org/');
    if (!/^https:\/\/upload\.wikimedia\.org\//.test(url)) continue;
    images[id] = { url, page: info.descriptionurl, author: tidy(author).slice(0, 400), license, licenseUrl: licenseUrl || 'https://creativecommons.org/publicdomain/mark/1.0/' };
  }
}

// 6. 정리합니다
const name = (id) => tidy(korean(labels[id]?.ko));
const list = dishes
  .map((e) => {
    // 위키미디어 분류 항목을 분류로 잘못 적은 경우가 있어 분류: 로 시작하는 이름은 뺍니다
    const kinds = [...new Set([...values(e, 'P31'), ...values(e, 'P279')].filter((t) => !GENERIC.has(t)).map(name).filter((k) => k && !k.startsWith('분류:')))];
    const materials = [...new Set(values(e, 'P186').map((m) => tidy(korean(labels[m]?.ko) || labels[m]?.en || labels[m]?.ko)).filter(Boolean))];
    const hidden = HIDDEN_DESC.get(e.id);
    const ko = hidden === 'ko' || META_DESC.test(e.descriptions?.ko?.value || '') ? '' : tidy(e.descriptions?.ko?.value);
    const title = e.sitelinks?.kowiki?.title;
    return {
      id: e.id,
      name: FIXED_LABEL.get(e.id) ?? tidy(e.labels.ko.value),
      en: HIDDEN_LABEL.get(e.id) === 'en' ? '' : tidy(e.labels?.en?.value),
      countries: countryOf.get(e.id),
      desc: ko,
      ...(ko ? {} : { descEn: hidden === 'en' ? '' : tidy(e.descriptions?.en?.value) }),
      kinds,
      materials,
      ...(title ? { wiki: 'https://ko.wikipedia.org/wiki/' + encodeURIComponent(title.replaceAll(' ', '_')) } : {}),
      ...(images[e.id] ? { image: images[e.id] } : {}),
    };
  })
  .sort((a, b) => a.name.localeCompare(b.name, 'ko') || a.id.localeCompare(b.id));

if (new Set(list.map((d) => d.id)).size !== list.length) throw Error('항목 ID가 겹칩니다');
const missing = (old?.dishes || []).filter((d) => !list.some((x) => x.id === d.id));
if (missing.length) throw Error('이전 자료에 있던 항목이 빠졌습니다. 위키데이터에서 합쳐졌는지 확인한 뒤 직접 지워 주세요: ' + missing.map((d) => d.id + ' ' + d.name).join(', '));
if (old && JSON.stringify(old.dishes) === JSON.stringify(list)) {
  console.log('변경 없음');
  process.exit(0);
}
const data = {
  source: {
    name: '위키데이터',
    url: 'https://www.wikidata.org/wiki/Wikidata:Licensing',
    license: 'CC0 1.0',
    fetchedAt: new Date().toISOString().slice(0, 10),
    rule: '나라마다 요리 분류가 그 나라 요리이거나 그 요리의 일부인 음식, 그런 요리의 하위 항목, 원산지가 그 나라인 음식 가운데 한국어 이름이 한글로 적힌 항목. 한국은 한국 요리와 그 하위 분류인 대한민국 요리, 조선민주주의인민공화국 요리를 모두 한국 요리로 보고, 오스트레일리아는 그 하위 분류인 현대 오스트레일리아 요리도 오스트레일리아 요리로 봅니다. 나라는 항목에 직접 적힌 요리 분류, 일부, 원산지로 정하고, 직접 적힌 나라가 없는 하위 항목만 두 나라 이하의 요리로 적힌 상위 항목의 나라를 물려받습니다. 원산지로 고를 때 한국은 대한민국, 조선민주주의인민공화국, 한국이 원산지인 음식을 모두 받고, 다른 나라는 와인과 농산물 품종 같은 항목이 많아 요리 분류에 속하는 항목만 받습니다. 음식점, 상표, 제조사가 있는 상품과 사람이 확인해 요리가 아니거나 그 나라 요리로 보기 어려운 항목은 뺍니다. 나라는 한국어 이름이 한글로 적힌 요리가 5개 이상인 곳만 넣고, 나라 고르기의 지역 묶음은 유엔 통계국 M49 지역 구분을 따릅니다.',
    countries: COUNTRIES.map((c) => ({ name: c.name, cuisine: c.cuisine, region: c.region })),
  },
  images: { name: '위키미디어 공용', url: 'https://commons.wikimedia.org/', note: '사진마다 지은이와 이용 조건을 따로 적습니다.' },
  dishes: list,
};
writeFileSync(new URL(outPath.href + '.tmp'), JSON.stringify(data) + '\n');
renameSync(new URL(outPath.href + '.tmp'), outPath);
console.log(`항목 ${list.length}개, 사진 ${list.filter((d) => d.image).length}개, 설명 ${list.filter((d) => d.desc).length}개, 위키백과 ${list.filter((d) => d.wiki).length}개`);
for (const c of COUNTRIES) console.log(c.name, list.filter((d) => d.countries.includes(c.name)).length);
