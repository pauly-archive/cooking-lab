// NHLBI 공개 웹 레시피의 정보만 수집합니다. 책 PDF, 사진, 로고는 수집하지 않습니다.
import { JSDOM } from 'jsdom';
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
const BASE='https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes';
const POLICY='https://www.nhlbi.nih.gov/about/contact/trademark-branding-and-logo';
const headers={'User-Agent':'PaulyArchiveCookingLab/1.0 (https://github.com/pauly-archive/cooking-lab; public recipes)'};
const outPath='src/data/nih-recipes.json';
const slugTitles = [
  ['20-Minute Chicken Creole','치킨 크리올'],
  ['Alaska Salmon Salad','알래스카 연어 샐러드'],
  ['Apple Coffee Cake','사과 커피 케이크'],
  ['Asian-Style Steamed Salmon','아시아식 연어찜'],
  ['Asparagus With Lemon Sauce','레몬 소스 아스파라거스'],
  ['Autumn Salad','가을 샐러드'],
  ['Baby Spinach With Golden Raisins and Pine Nuts','건포도와 잣을 곁들인 어린 시금치'],
  ['Baked Fish','오븐 생선구이'],
  ['Baked French Fries','오븐 감자튀김'],
  ['Baked Salmon Dijon','디종 머스터드 연어구이'],
  ['Baked Tilapia With Tomatoes','토마토 틸라피아 구이'],
  ['Braised Cod With Leeks','리크와 대구 조림'],
  ['Caribbean Pink Beans','카리브식 핑크빈'],
  ['Chicken and Mushroom Fricassee','닭고기 버섯 프리카세'],
  ['Chicken Chile Stew','닭고기 칠리 스튜'],
  ['Chicken Picadillo','닭고기 피카디요'],
  ['Chicken Salad','닭고기 샐러드'],
  ['Cold Fusilli Pasta with Summer Vegetables','여름 채소 푸실리 냉파스타'],
  ['Couscous With Carrots, Walnuts, and Raisins','당근, 호두, 건포도 쿠스쿠스'],
  ['Creamy Squash Soup With Shredded Apples','사과채 호박 크림 수프'],
  ['Flavorful Green Beans','그린빈 요리'],
  ['Fresh Lumpia (Lumpiang Sariwa)','필리핀식 생 룸피아'],
  ['Garden Potato Salad','가든 감자 샐러드'],
  ['Grapesicles','포도 아이스바'],
  ['Grilled Tuna With Chickpea and Spinach Salad','병아리콩 시금치 샐러드와 참치구이'],
  ['Hawaiian Huli Huli Chicken','하와이식 훌리훌리 치킨'],
  ['Heavenly Chicken With Angel Hair Pasta','닭고기 엔젤헤어 파스타'],
  ['Homemade Turkey Soup','칠면조 수프'],
  ['Lentil Soup','렌틸콩 수프'],
  ['Mango Shake','망고 셰이크'],
  ['Marinated Chicken (Adobong Manok)','필리핀식 치킨 아도보'],
  ['Minestrone Soup','미네스트로네 수프'],
  ['Mushroom Penne','버섯 펜네'],
  ['New Orleans Red Beans','뉴올리언스식 붉은콩'],
  ['Oven-Fried Yucca','오븐 유카 구이'],
  ['Pinto Beans','핀토빈 요리'],
  ['Pita Pizzas','피타 피자'],
  ['Rainbow Fruit Salad','무지개 과일 샐러드'],
  ['Red Beans and Rice','붉은콩 밥'],
  ['Roasted Beets with Orange Sauce','오렌지 소스 비트 구이'],
  ['Savory Potato Salad','감자 샐러드'],
  ['Spicy Southern Barbecued Chicken','미국 남부식 매콤한 바비큐 치킨'],
  ['Strawberry Banana Yogurt Parfait','딸기 바나나 요거트 파르페'],
  ['Summer Breeze Smoothie','여름 스무디'],
  ['Sweet Potato Custard','고구마 커스터드'],
  ['Tropical Fruit Compote','열대 과일 콩포트'],
  ['Turkey and Beef Meatballs with Whole-Wheat Spaghetti','칠면조 소고기 미트볼 통밀 스파게티'],
  ['Turkey Bolognese With Shell Pasta','칠면조 볼로네제 조개 파스타'],
  ['Turkey Club Burger','칠면조 클럽 버거'],
  ['Tuscan Beans With Tomatoes and Oregano','토스카나식 토마토 오레가노 콩 요리'],
  ['Vegetable Stew','채소 스튜'],
  ['Vietnamese Fresh Spring Rolls (Gỏi Cuốn)','베트남식 월남쌈'],
  ['Wiki (Fast) Rice','빠른 위키 라이스'],
  ['Zucchini Medley','주키니 모둠 채소'],
];
const titles=new Map(slugTitles.map(([en,ko])=>[en.toLowerCase(),ko]));
const plain = e => e?.textContent?.replace(/\s+/g,' ').trim()||'';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const get=async url=>{
  const r=await fetch(url,{headers,signal:AbortSignal.timeout(30000)});
  if(!r.ok)throw Error('HTTP '+r.status+' '+url);
  if(!new URL(r.url).hostname.endsWith('nhlbi.nih.gov'))throw Error('출처 도메인 변경');
  return new JSDOM(await r.text(),{url:r.url}).window;
};
const sections=(body,heading)=>{
  const h=[...body.querySelectorAll('h2,h3,h4')].find(x=>plain(x).toLowerCase()===heading);
  if(!h)return [];
  const rows=[];
  for(let e=h.nextElementSibling;e&&!/^H2$/.test(e.tagName);e=e.nextElementSibling){
    if(/^H[34]$/.test(e.tagName))continue;
    if(e.tagName==='UL'||e.tagName==='OL')rows.push(...[...e.children].filter(x=>x.tagName==='LI').map(plain));
    else if(e.tagName==='P' && !/^tip\s*:/i.test(plain(e)))rows.push(plain(e));
  }
  return rows.filter(Boolean);
};
const fractions={'½':'1/2','¼':'1/4','¾':'3/4','⅓':'1/3','⅔':'2/3','⅛':'1/8','⅜':'3/8','⅝':'5/8','⅞':'7/8'};
function parseAmount(s){
  return s.split(' ').reduce((sum,n)=>{const [a,b]=n.split('/').map(Number);return sum+(b?a/b:a);},0);
}
function ingredient(raw){
  const normalized=raw.replace(/[½¼¾⅓⅔⅛⅜⅝⅞]/g, ch=>' '+fractions[ch]).replace(/\s+/g,' ').trim();
  // 대체량, 범위, 양 불명은 원문 유지. 확실한 단위만 환산합니다.
  if(/\b(?:or|to)\b|\d\s*[-–—]\s*\d|\(.*\d.*\)/i.test(normalized))return {name:raw,amount:null,unit:''};
  const m=/^(\d+ \d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)\s+(C|Tbsp|Tbs|tsp|oz|lb|lbs|cups?|tablespoons?|teaspoons?|ounces?|pounds?|g|mg|mL|ml)\b\s+(.+)$/i.exec(normalized);
  if(!m)return {name:raw,amount:null,unit:''};
  const amount=parseAmount(m[1]);if(!Number.isFinite(amount)||amount<=0)return {name:raw,amount:null,unit:''};
  return {name:m[3],amount,unit:m[2]};
}
const policy=await get(POLICY);
if(!plain(policy.document.querySelector('main')).toLowerCase().includes('public domain'))throw Error('공개 이용 조건을 재확인해 주세요.');
policy.close();
const list=await get(BASE+'?items_per_page=100');
const links=[...list.document.querySelectorAll('.views-field-title a')].map(a=>({title:plain(a),url:a.href}));
list.close();
if(links.length<50 || new Set(links.map(x=>x.url)).size!==links.length || links.some(x=>!x.url.startsWith(BASE+'/')))throw Error('목록 수집 불완전');
const result=[];
for(let i=0;i<links.length;i+=3){
  const batch=await Promise.all(links.slice(i,i+3).map(async ({title,url})=>{
    const w=await get(url);
    try {
      const d=w.document, body=d.querySelector('main .field--name-body');
      if(!body || /©|copyright|used with permission|all rights reserved/i.test(plain(body)))return null;
      let group='';
      const ingredients=sections(body,'ingredients').flatMap(raw=>{
        if(/^For .+:$/i.test(raw)){group=raw.slice(0,-1);return [];}
        return [{...ingredient(raw),...(group?{group}:{})}];
      }), steps=sections(body,'directions');
      const field=name=>plain(d.querySelector('.field--name-field-'+name));
      const servingsText=field('yields'), sm=/^(\d+)\s+servings?$/i.exec(servingsText);
      const sourceBook=[...body.querySelectorAll('p')].map(plain).find(t=>/^Recipe Source:/i.test(t))?.replace(/^Recipe Source:\s*/i,'')||'';
      if(!ingredients.length||!steps.length||!sourceBook||!sm){console.log('형식 검토 필요',title,ingredients.length,steps.length,servingsText,sourceBook);return null;}
      const n=(v,pattern)=>{const m=pattern.exec(v);return m?Number(m[1]):null;};
      return {id:'nih-'+url.split('/').at(-1),title:titles.get(title.toLowerCase())||title,originalTitle:title,servings:Number(sm[1]),ingredients,steps,prepTime:field('prep-time'),cookTime:field('cook-time'),servingSize:field('serving-size'),nutrition:{kcal:n(field('calories'),/^(\d+(?:\.\d+)?)$/),sodium:n(field('sodium'),/^(\d+(?:\.\d+)?)\s*mg$/i)},sourceBook,url};
    } finally {w.close();}
  }));
  result.push(...batch.filter(Boolean));console.log('수집',result.length,'/',links.length);await pause(300);
}
if(result.length<40)throw Error('검증 가능한 레시피 부족');
const old=existsSync(outPath)?JSON.parse(readFileSync(outPath,'utf8')):null;
if(old?.recipes.some(r=>!result.some(s=>s.id===r.id)))throw Error('기존 항목 누락');
if(old&&JSON.stringify(old.recipes)===JSON.stringify(result)){console.log('변경 없음');process.exit(0);}
const data={source:{name:'미국 국립심장폐혈액연구소 NHLBI',url:BASE,license:'Public domain',policy:POLICY,fetchedAt:new Date().toISOString().slice(0,10),attribution:'Source: National Heart, Lung, and Blood Institute; National Institutes of Health; U.S. Department of Health and Human Services.'},recipes:result};
writeFileSync(outPath+'.tmp',JSON.stringify(data,null,2)+'\n');renameSync(outPath+'.tmp',outPath);
console.log('검증 완료',result.length);
