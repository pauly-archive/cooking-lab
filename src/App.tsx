import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { DishesPage } from './DishesPage';
import { FridgePage } from './FridgePage';
import { Layout } from './Layout';
import { LoginPage } from './LoginPage';
import { ShoppingPage } from './ShoppingPage';
import { StatusPage } from './StatusPage';
import { addItems, isShoppingItem, itemsFromRecipe, type ShoppingItem } from './shopping';
import { startAutoSync } from './sync';
import { isArrayOf, isStr, newId, useStored } from './store';
import { PUBLIC_SOURCE, PUBLIC_SOURCES, isPublicId, sourceShort } from './publicSources';
import { Field, KV, Note, PageHeader, Planned, Section, Segmented, Tag, TagList, TextLink } from './ui';
import {
  allTags,
  CUISINE_CLASS,
  CUISINES,
  type Cuisine,
  type Ingredient,
  formatAmount,
  formatQuantity,
  ingredientToLine,
  isLog,
  isRecipe,
  matchesIngredients,
  ingredientMatches,
  koreanIngredientKeywords,
  matchesText,
  parseIngredientLine,
  scaleIngredients,
  shortName,
  toMl,
  unitLabel,
  withCelsius,
  US_LABEL_ML,
  type CookLog,
  type Recipe,
} from './recipes';

const NAV = [
  { to: '/', label: '레시피' },
  { to: '/new', label: '새 레시피' },
  { to: '/log', label: '요리 기록' },
  { to: '/fridge', label: '재료로 찾기' },
  { to: '/shopping', label: '장보기' },
  { to: '/dishes', label: '요리 사전' },
  { to: '/units', label: '계량' },
  { to: '/login', label: '로그인' },
  { to: '/about', label: '안내' },
];

const today = () => new Date().toISOString().slice(0, 10);

export function App() {
  useEffect(() => startAutoSync(), []);
  const [recipes, setRecipes] = useStored<Recipe[]>('recipes', [], isArrayOf(isRecipe));
  const [logs, setLogs] = useStored<CookLog[]>('logs', [], isArrayOf(isLog));
  const [favPublic, setFavPublic] = useStored<string[]>('fav-public', [], isArrayOf(isStr));
  const [shopping, setShopping] = useStored<ShoppingItem[]>('shopping', [], isArrayOf(isShoppingItem));
  // 공개 레시피는 읽기 전용이고 크기가 커서 첫 화면과 따로 불러옵니다. 즐겨찾기만 따로 저장합니다
  const [publicRecipes, setPublicRecipes] = useState<Recipe[] | null>(null);
  const [publicFailed, setPublicFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    import('./publicRecipes').then((m) => alive && setPublicRecipes(m.PUBLIC_RECIPES)).catch(() => { if (alive) { setPublicRecipes([]); setPublicFailed(true); } });
    return () => { alive = false; };
  }, []);
  const all = useMemo(() => [...recipes, ...(publicRecipes ?? []).map((r) => ({ ...r, fav: favPublic.includes(r.id) }))], [recipes, publicRecipes, favPublic]);
  const waiting = publicRecipes === null ? <p className="muted">공개 레시피를 불러오는 중입니다.</p> : null;
  const upsert = (r: Recipe) => setRecipes((list) => (list.some((x) => x.id === r.id) ? list.map((x) => (x.id === r.id ? r : x)) : [r, ...list]));
  const remove = (id: string) => {
    setRecipes((list) => list.filter((x) => x.id !== id));
    setLogs((list) => list.filter((l) => l.recipeId !== id));
  };
  const toggleFav = (id: string) =>
    isPublicId(id)
      ? setFavPublic((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]))
      : setRecipes((list) => list.map((x) => (x.id === id ? { ...x, fav: !x.fav } : x)));
  const addLog = (l: CookLog) => setLogs((list) => [l, ...list]);
  const removeLog = (id: string) => setLogs((list) => list.filter((l) => l.id !== id));
  /** 담은 개수를 돌려줍니다. 아직 사지 않은 같은 재료는 다시 담지 않습니다 */
  const addShopping = (items: Omit<ShoppingItem, 'id'>[]) => {
    const next = addItems(shopping, items, newId);
    if (next.added) setShopping(next.list);
    return next.added;
  };
  const recipeIds = useMemo(() => new Set(all.map((r) => r.id)), [all]);

  return (
    <Layout title="Cooking Lab" nav={NAV}>
      {publicFailed ? <Note>공개 레시피를 불러오지 못했습니다. 내 레시피와 기록은 그대로 쓸 수 있습니다. 새로고침하면 다시 시도합니다.</Note> : null}
      <Routes>
        <Route path="/" element={waiting ?? <RecipeList recipes={all} logs={logs} toggleFav={toggleFav} />} />
        <Route path="/new" element={<RecipeForm onSave={upsert} />} />
        <Route path="/r/:id" element={waiting ?? <RecipeDetail recipes={all} logs={logs} toggleFav={toggleFav} remove={remove} addLog={addLog} copy={upsert} addShopping={addShopping} />} />
        <Route path="/r/:id/edit" element={<EditRoute recipes={recipes} onSave={upsert} />} />
        <Route path="/log" element={waiting ?? <LogPage recipes={all} logs={logs} removeLog={removeLog} />} />
        <Route path="/shopping" element={<ShoppingPage items={shopping} setItems={setShopping} recipeIds={recipeIds} />} />
        <Route path="/dishes" element={<DishesPage recipes={all} />} />
        <Route path="/fridge" element={waiting ?? <FridgePage recipes={all} />} />
        <Route path="/units" element={<UnitsPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/status" element={<StatusPage />} />
        <Route path="/sync" element={<Navigate to="/login" replace />} />
        <Route path="/about" element={<About />} />
        <Route path="*" element={<NotFound what="화면" />} />
      </Routes>
    </Layout>
  );
}

function RecipeList({ recipes, logs, toggleFav }: { recipes: Recipe[]; logs: CookLog[]; toggleFav: (id: string) => void }) {
  // 요리 사전의 레시피 링크는 ?q= 로 검색어를 넘깁니다
  const [params] = useSearchParams();
  const [text, setText] = useState(() => params.get('q') ?? '');
  const [have, setHave] = useState('');
  const [tag, setTag] = useState('');
  const [favOnly, setFavOnly] = useState(false);
  const [origin, setOrigin] = useState<'all' | 'public' | 'mine'>('all');
  const [cuisineFilter,setCuisineFilter]=useState('');
  const [provider,setProvider]=useState('');
  const [partial,setPartial]=useState(false);
  const [page,setPage]=useState(0);
  const pageSize=12;
  const tags = useMemo(() => allTags(recipes), [recipes]);
  const shown = recipes.filter(
    (r) =>
      matchesText(r, text) &&
      (partial&&have.trim() ? ingredientMatches(r,have).matched>0 : matchesIngredients(r,have)) &&
      (!tag || r.tags.includes(tag)) &&
      (!favOnly || r.fav) &&
      (origin === 'all' || (origin === 'public') === !!r.source) &&
      (!cuisineFilter||r.cuisine===cuisineFilter) && (!provider||r.source===provider),
  );
  if(partial&&have.trim()) shown.sort((a,b)=>ingredientMatches(b,have).matched-ingredientMatches(a,have).matched);
  const pageCount=Math.max(1,Math.ceil(shown.length/pageSize));
  const currentPage=Math.min(page,pageCount-1);
  const cooked = (id: string) => logs.filter((l) => l.recipeId === id).length;

  return (
    <>
      <PageHeader
        title="레시피 둘러보기"
        desc="공개 레시피와 내 레시피를 이름, 요리 종류, 가진 재료로 찾습니다."
        actions={
          <Link to="/new" className="btn btn-primary">
            새 레시피
          </Link>
        }
      />
      {recipes.length === 0 ? (
        <div className="panel p-4 text-sm">
          <p>아직 적은 레시피가 없습니다.</p>
          <ol className="muted mt-2 list-decimal pl-5">
            <li>새 레시피에서 이름, 인분, 재료, 순서를 적습니다.</li>
            <li>레시피 화면에서 인분을 바꾸면 재료 양이 같이 바뀝니다.</li>
            <li>요리했으면 기록 남기기로 날짜와 평점을 적습니다.</li>
          </ol>
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="이름이나 태그">
              <input className="input" value={text} onChange={(e) => {setText(e.target.value);setPage(0);}} placeholder="예: 찌개" />
            </Field>
            <Field label="가진 재료 (쉼표나 띄어쓰기로 구분)">
              <input className="input" value={have} onChange={(e) => {setHave(e.target.value);setPage(0);}} placeholder="예: 달걀, 양파" />
            </Field>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Segmented
              size="sm"
              label="출처"
              value={origin}
              onChange={v=>{setOrigin(v);setPage(0);setProvider('');}}
              options={[
                { value: 'all', label: '전체' },
                { value: 'public', label: '공개 레시피' },
                { value: 'mine', label: '내 레시피' },
              ]}
            />
            <label className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" checked={favOnly} onChange={(e) => {setFavOnly(e.target.checked);setPage(0);}} /> 즐겨찾기만
            </label>
            <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={partial} onChange={e=>{setPartial(e.target.checked);setPage(0);}}/> 일부 재료도 포함</label>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <label><span className="label">요리 종류</span><select className="input" value={cuisineFilter} onChange={e=>{setCuisineFilter(e.target.value);setPage(0);}}><option value="">전체</option>{CUISINES.map(c=><option key={c}>{c}</option>)}</select></label>
            <label><span className="label">태그</span><select className="input" value={tag} onChange={e=>{setTag(e.target.value);setPage(0);}}><option value="">전체</option>{tags.map(t=><option key={t}>{t}</option>)}</select></label>
            <label><span className="label">자료 제공기관</span><select className="input" value={provider} disabled={origin==='mine'} onChange={e=>{setProvider(e.target.value);setPage(0);}}><option value="">전체</option>{PUBLIC_SOURCES.map(p=><option key={p.name} value={p.name}>{p.name}</option>)}</select></label>
          </div>
          <p className="faint mt-3 text-xs">
            {recipes.length}개 중 {shown.length}개
          </p>
          <ul className="mt-2 divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {shown.slice(currentPage*pageSize,(currentPage+1)*pageSize).map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <Link to={`/r/${r.id}`} className="font-medium hover:underline">
                    {r.title}
                  </Link>
                  {r.originalTitle?<p className="faint text-xs">{r.originalTitle}</p>:null}
                  <p className="faint truncate text-xs">
                    {r.source ? `${sourceShort(r.id)}, ` : ''}
                    {r.servings ? `${r.servings}인분` : '인분 표시 없음'}, 재료 {r.ingredients.length}가지{cooked(r.id) ? `, ${cooked(r.id)}번 요리함` : ''}{have.trim()? `, 검색 재료 ${ingredientMatches(r,have).matched}/${ingredientMatches(r,have).total}`:''}
                  </p>
                </div>
                <TagList>
                  {r.cuisine ? <span className={`ing ${CUISINE_CLASS[r.cuisine]}`}>{r.cuisine}</span> : null}
                  {r.tags.slice(0, 2).map((t) => (
                    <Tag key={t}>{t}</Tag>
                  ))}
                </TagList>
                <button type="button" className="btn btn-sm" aria-pressed={r.fav} onClick={() => toggleFav(r.id)}>
                  {r.fav ? '즐겨찾기 해제' : '즐겨찾기'}
                </button>
              </li>
            ))}
          </ul>
          {shown.length === 0 ? <p className="muted mt-3 text-sm">조건에 맞는 레시피가 없습니다.</p> : null}
          {pageCount>1?<div className="my-3 flex justify-center items-center gap-3"><button className="btn btn-sm" disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>이전</button><span className="text-sm">{currentPage+1} / {pageCount}</span><button className="btn btn-sm" disabled={currentPage===pageCount-1} onClick={()=>setPage(currentPage+1)}>다음</button></div>:null}
          <details className="more mt-4"><summary>공개 자료 출처</summary>{PUBLIC_SOURCES.map(p=><p className="faint text-xs mt-2" key={p.name}><TextLink to={p.url}>{p.name}</TextLink>, {p.license}</p>)}<p className="faint text-xs">NIH 레시피와 위키북스 레시피의 한국어 제목, 재료와 조리 순서의 한국어 번역, 검색용 분류는 이 사이트가 붙였습니다. 상세 화면에서 영문 원문을 함께 볼 수 있으며 사진은 사용하지 않습니다.</p><p className="faint text-xs">위키북스 레시피는 누구나 고칠 수 있는 문서라 옮긴 판 번호와 기여 기록을 함께 남기고, 한국어 번역도 원문과 같은 CC BY-SA 4.0 조건으로 공개합니다. 한식은 위키북스 한식 분류의 레시피를 모두 옮겼고, 다른 나라 레시피는 재료와 순서가 온전한 것을 골랐습니다. 나라 태그는 위키북스 분류를 따릅니다.</p></details>
        </>
      )}
    </>
  );
}

function EditRoute({ recipes, onSave }: { recipes: Recipe[]; onSave: (r: Recipe) => void }) {
  const { id } = useParams();
  const r = recipes.find((x) => x.id === id);
  if (!r) return <NotFound />;
  return <RecipeForm initial={r} onSave={onSave} />;
}

function NotFound({ what = '레시피' }: { what?: string }) {
  return (
    <>
      <PageHeader title={`${what}를 찾지 못했습니다`} desc="주소가 바뀌었거나 지운 항목입니다." />
      <TextLink to="/">레시피 목록으로</TextLink>
    </>
  );
}

function RecipeForm({ initial, onSave }: { initial?: Recipe; onSave: (r: Recipe) => void }) {
  const nav = useNavigate();
  const [title, setTitle] = useState(initial?.title ?? '');
  // 인분 표시가 없는 공개 레시피를 복사했으면 비워 두고 직접 적게 합니다
  const [servings, setServings] = useState(String(initial ? initial.servings || '' : 2));
  const [ing, setIng] = useState(initial ? initial.ingredients.map(ingredientToLine).join('\n') : '');
  const [steps, setSteps] = useState(initial ? initial.steps.join('\n') : '');
  const [tags, setTags] = useState(initial ? initial.tags.join(', ') : '');
  const [memo, setMemo] = useState(initial?.memo ?? '');
  const [cuisine, setCuisine] = useState<Cuisine>(initial?.cuisine ?? '한식');
  const [err, setErr] = useState('');

  const submit = () => {
    const n = Number(servings);
    if (!title.trim()) return setErr('이름을 적어 주세요.');
    if (!Number.isFinite(n) || n <= 0) return setErr('인분은 0보다 큰 숫자로 적어 주세요.');
    const r: Recipe = {
      ...initial,
      id: initial?.id ?? newId(),
      title: title.trim(),
      servings: n,
      ingredients: initial && ing===initial.ingredients.map(ingredientToLine).join('\n') ? initial.ingredients : ing.split('\n').map(parseIngredientLine).filter((x) => x !== null),
      steps: steps
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      tags: [...new Set(tags.split(',').map((t) => t.trim()).filter(Boolean))],
      memo: memo.trim(),
      fav: initial?.fav ?? false,
      createdAt: initial?.createdAt ?? today(),
      cuisine,
    };
    onSave(r);
    nav(`/r/${r.id}`);
  };

  return (
    <>
      <PageHeader title={initial ? '레시피 고치기' : '새 레시피'} desc="재료는 한 줄에 하나씩 이름 양 단위 순서로 적습니다. 예: 양파 1 개, 간장 2 큰술, 소금 약간" />
      <div className="grid max-w-2xl gap-3">
        <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
          <Field label="이름">
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="인분">
            <input className="input" inputMode="decimal" value={servings} onChange={(e) => setServings(e.target.value)} />
          </Field>
        </div>
        <Field label="재료 (한 줄에 하나)">
          <textarea className="input min-h-32" value={ing} onChange={(e) => setIng(e.target.value)} />
        </Field>
        <Field label="순서 (한 줄에 한 단계)">
          <textarea className="input min-h-32" value={steps} onChange={(e) => setSteps(e.target.value)} />
        </Field>
        <Field label="요리 종류 (재료 태그 색이 바뀝니다)" group>
          <Segmented size="sm" label="요리 종류" value={cuisine} onChange={setCuisine} options={CUISINES.map((c) => ({ value: c, label: c }))} />
        </Field>
        <Field label="태그 (쉼표로 구분)">
          <input className="input" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="예: 한식, 국물" />
        </Field>
        <Field label="메모">
          <textarea className="input min-h-20" value={memo} onChange={(e) => setMemo(e.target.value)} />
        </Field>
        <div aria-live="polite">{err ? <Note tone="warn">{err}</Note> : null}</div>
        <div className="flex gap-2">
          <button type="button" className="btn btn-primary" onClick={submit}>
            저장
          </button>
          <button type="button" className="btn" onClick={() => nav(-1)}>
            취소
          </button>
        </div>
      </div>
    </>
  );
}

function RecipeDetail(props: Parameters<typeof RecipeDetailContent>[0]) {
  const {id}=useParams();
  return <RecipeDetailContent key={id} {...props}/>;
}

function RecipeDetailContent({
  recipes,
  logs,
  toggleFav,
  remove,
  addLog,
  copy,
  addShopping,
}: {
  recipes: Recipe[];
  logs: CookLog[];
  toggleFav: (id: string) => void;
  remove: (id: string) => void;
  addLog: (l: CookLog) => void;
  copy: (r: Recipe) => void;
  addShopping: (items: Omit<ShoppingItem, 'id'>[]) => number;
}) {
  const { id } = useParams();
  const nav = useNavigate();
  const r = recipes.find((x) => x.id === id);
  const [servings, setServings] = useState<number | null>(null);
  const [date, setDate] = useState(today());
  const [rating, setRating] = useState(3);
  const [note, setNote] = useState('');
  const [prepared,setPrepared]=useState<number[]>([]);
  const [completed,setCompleted]=useState<number[]>([]);
  const [showOriginal,setShowOriginal]=useState(false);
  const [shopMessage,setShopMessage]=useState('');
  if (!r) return <NotFound />;
  const target = servings ?? r.servings;
  const scaled = scaleIngredients(r.ingredients, r.servings, target);
  const mine = logs.filter((l) => l.recipeId === r.id);

  return (
    <>
      <PageHeader
        title={r.title}
        desc={r.memo || r.originalTitle || undefined}
        actions={
          <>
            <button type="button" className="btn" aria-pressed={r.fav} onClick={() => toggleFav(r.id)}>
              {r.fav ? '즐겨찾기 해제' : '즐겨찾기'}
            </button>
            {r.source ? (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  const mine: Recipe = { ...r, id: newId(), fav: false, source: undefined, createdAt: today(), memo: `${r.source}의 ${r.title}을 옮겨 왔습니다.${r.servings ? '' : ' 원문에 인분 표시가 없어 고칠 때 인분을 적어야 합니다.'}` };
                  copy(mine);
                  nav(`/r/${mine.id}/edit`);
                }}
              >
                내 레시피로 복사
              </button>
            ) : (
              <>
                <Link to={`/r/${r.id}/edit`} className="btn">
                  고치기
                </Link>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    if (confirm('이 레시피와 요리 기록을 지울까요?')) {
                      remove(r.id);
                      nav('/');
                    }
                  }}
                >
                  지우기
                </button>
              </>
            )}
          </>
        }
      />
      {r.id.startsWith('wb-')?<Note tone="warn">누구나 고칠 수 있는 위키북스 요리책의 레시피입니다. 이 사이트가 내용을 따로 검증하지 않았으니 재료 양과 익힘 정도는 직접 확인해 주세요. {r.translated?'영문 원문을 이 사이트가 한국어로 옮기면서 화씨 온도와 인치에는 미터법 어림값을 붙였습니다. 컵과 온스는 원문 단위 그대로이며 나라마다 크기가 다를 수 있습니다. 원문은 아래 버튼으로 볼 수 있습니다.':'원문이 바뀌어 번역을 다시 확인하는 동안 영문 원문을 보여 줍니다.'}</Note>:r.language==='en'?<Note>{r.translated?'영문 원자료를 이 사이트가 한국어로 옮겼습니다. 단위는 원자료의 미국식 컵과 술을 그대로 쓰고, 화씨 온도에는 섭씨 어림값을 붙였습니다. 원문은 아래 버튼으로 볼 수 있습니다.':'제목은 한국어로 표시합니다. 조리 순서와 재료의 세부 내용은 원자료인 영문으로 제공합니다. 수량을 확인할 수 없는 항목은 원래 문구로 남깁니다.'}</Note>:null}
      {r.prepTime||r.cookTime||r.totalTime||r.servingSize?<div className="flex flex-wrap gap-4 border-y border-[var(--border)] py-2 my-3 text-sm">{r.prepTime?<span>준비 {r.prepTime}</span>:null}{r.cookTime?<span>조리 {r.cookTime}</span>:null}{r.totalTime?<span>전체 {r.totalTime}</span>:null}{r.servingSize?<span>1회 제공량 {r.servingSize}</span>:null}</div>:null}
      <IngredientChips list={r.ingredients} cuisine={r.cuisine} />
      {r.dishId ? <p className="mt-1 text-xs"><Link className="link" to={`/dishes?id=${r.dishId}`}>요리 사전에서 이 요리 보기</Link></p> : null}
      {r.tags.length ? (
        <div className="mt-2">
          <TagList>
            {r.tags.map((t) => (
              <Tag key={t}>{t}</Tag>
            ))}
          </TagList>
        </div>
      ) : null}
      <div className="mt-4 grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Section
          title="재료"
          aside={
            !r.servings ? <span className="faint text-xs">원문에 인분 표시가 없습니다</span> :
            <label className="flex items-center gap-2 text-sm">
              인분
              <input
                className="input !w-20"
                type="number"
                min={0.5}
                step={0.5}
                value={target}
                onChange={(e) => setServings(Math.max(0.5, Number(e.target.value) || r.servings))}
              />
            </label>
          }
        >
          {target !== r.servings ? <p className="faint mb-2 text-xs">원래 {r.servings}인분 기준에서 바꾼 양입니다. 수량을 나누기 어려운 재료는 원문 그대로 표시합니다.</p> : null}
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="faint text-xs">준비한 재료 {prepared.length}/{scaled.length}개</p>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                const items = itemsFromRecipe(r, scaled, prepared, today());
                if (!items.length) { setShopMessage('준비하지 않은 재료가 없습니다.'); return; }
                const added = addShopping(items);
                setShopMessage(added ? `장보기에 ${added}개를 담았습니다. 준비했다고 체크한 재료는 뺐습니다.` : '이미 장보기에 담긴 재료입니다.');
              }}
            >
              장보기에 담기
            </button>
          </div>
          <div role="status" aria-live="polite">
            {shopMessage ? <p className="faint mb-2 text-xs">{shopMessage} <Link className="link" to="/shopping">장보기 보기</Link></p> : null}
          </div>
          <ul className="space-y-1 text-sm">
            {scaled.map((i, k) => (
              <li key={k} className="border-b border-[var(--border)] py-1">
                {i.group && i.group!==scaled[k-1]?.group?<p className="h3 mb-1">{i.group}</p>:null}
                <label className="flex items-start gap-2 cursor-pointer"><input type="checkbox" className="mt-1 shrink-0" checked={prepared.includes(k)} onChange={e=>setPrepared(v=>e.target.checked?[...v,k]:v.filter(x=>x!==k))}/>
                  <span className="min-w-0 flex-1">{i.name}{showOriginal&&i.original?<span className="faint block text-xs">{i.original}</span>:r.language==='en'&&!r.translated&&koreanIngredientKeywords(i.name).length?<span className="faint block text-xs">{koreanIngredientKeywords(i.name).join(', ')}</span>:null}</span>
                  <span className="muted text-right shrink-0">{i.amount === null ? i.note ?? '' : `${formatQuantity(i.amount)} ${unitLabel(i.unit)}${i.note && target === r.servings ? ` (${i.note})` : ''}`}</span>
                </label>
              </li>
            ))}
          </ul>
        </Section>
        <Section title="순서">
          <div className="mb-2 flex items-center justify-between gap-2"><p className="faint text-xs">완료한 단계 {completed.length}/{r.steps.length}개</p><div className="flex gap-1">{r.translated?<button className="btn btn-sm" type="button" aria-pressed={showOriginal} onClick={()=>setShowOriginal(v=>!v)}>{showOriginal?'원문 숨기기':'원문 보기'}</button>:null}<button className="btn btn-sm" type="button" onClick={()=>{setPrepared([]);setCompleted([]);}}>체크 초기화</button></div></div>
          <ol className="space-y-2 text-sm leading-6">
            {r.steps.map((s, k) => (
              <li key={k} className="border-b border-[var(--border)] py-2"><label className="flex gap-2 items-start cursor-pointer"><input type="checkbox" className="mt-1.5 shrink-0" checked={completed.includes(k)} onChange={e=>setCompleted(v=>e.target.checked?[...v,k]:v.filter(x=>x!==k))}/><span>{k+1}. {withCelsius(s)}{showOriginal&&r.originalSteps?.[k]?<span className="faint block text-xs">{r.originalSteps[k]}</span>:null}</span></label></li>
            ))}
          </ol><p className="faint mt-2 text-xs">조리 체크는 현재 화면에서만 유지합니다.</p>
          {r.tip ? <Note>{r.tip}</Note> : null}
          {r.notes?.length ? (
            <div className="mt-4">
              <h3 className="h3 mb-1">참고</h3>
              <ul className="list-disc space-y-1 pl-5 text-sm leading-6">
                {r.notes.map((n, k) => (
                  <li key={k}>{withCelsius(n)}{showOriginal && r.originalNotes?.[k] ? <span className="faint block text-xs">{r.originalNotes[k]}</span> : null}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </Section>
      </div>
      {r.source||r.sourceUrl ? (
        <div className="faint mt-4 text-xs">
          <p>출처: <TextLink to={r.sourceUrl||PUBLIC_SOURCE.url}>{r.source||'원본 레시피 보기'}</TextLink>, {r.licenseUrl?<TextLink to={r.licenseUrl}>{r.sourceLicense}</TextLink>:r.sourceLicense||PUBLIC_SOURCE.license}. {r.sourceBook||''}</p>
          {r.historyUrl?<p>지은이: 위키북스 기여자, <TextLink to={r.historyUrl}>문서 기여 기록</TextLink></p>:null}
          {r.source && (r.nutrition?.kcal!=null||r.nutrition?.sodium!=null)?<p>원자료의 1회 제공량 기준{r.nutrition?.kcal != null ? ` 열량 ${r.nutrition.kcal} kcal` : ''}{r.nutrition?.sodium != null ? `, 나트륨 ${r.nutrition.sodium} mg` : ''}입니다.</p>:null}
          {r.attribution?<p>{r.attribution}</p>:null}
          <p>요리 종류와 검색용 태그는 이 사이트가 붙였습니다.</p>
        </div>
      ) : null}
      <Section title="요리 기록 남기기">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="날짜">
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="평점" group>
            <Segmented size="sm" label="평점" value={rating} onChange={setRating} options={[1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }))} />
          </Field>
          <Field label="메모" className="min-w-0 flex-1 basis-56">
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="예: 간장을 조금 줄이면 좋겠다" />
          </Field>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              addLog({ id: newId(), recipeId: r.id, date, rating, note: note.trim() });
              setNote('');
            }}
          >
            기록
          </button>
        </div>
        {mine.length ? (
          <ul className="mt-3 space-y-1 text-sm">
            {mine.map((l) => (
              <li key={l.id} className="muted">
                {l.date} 평점 {l.rating}
                {l.note ? `, ${l.note}` : ''}
              </li>
            ))}
          </ul>
        ) : null}
      </Section>
    </>
  );
}

function LogPage({ recipes, logs, removeLog }: { recipes: Recipe[]; logs: CookLog[]; removeLog: (id: string) => void }) {
  const name = (id: string) => recipes.find((r) => r.id === id)?.title ?? '지운 레시피';
  const sorted = [...logs].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      <PageHeader title="요리 기록" desc="레시피 화면에서 남긴 기록을 날짜순으로 모았습니다." />
      {sorted.length === 0 ? (
        <p className="muted text-sm">아직 기록이 없습니다. 레시피 화면 아래에서 기록을 남겨 주세요.</p>
      ) : (
        <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
          {sorted.map((l) => (
            <li key={l.id} className="flex items-center gap-3 py-2 text-sm">
              <span className="faint w-24 shrink-0">{l.date}</span>
              <Link to={`/r/${l.recipeId}`} className="min-w-0 flex-1 truncate hover:underline">
                {name(l.recipeId)}
              </Link>
              <span className="muted">평점 {l.rating}</span>
              <span className="muted hidden min-w-0 flex-1 truncate sm:block">{l.note}</span>
              <button type="button" className="btn btn-sm" onClick={() => removeLog(l.id)}>
                지우기
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function UnitsPage() {
  const [amount, setAmount] = useState('1');
  const [unit, setUnit] = useState<keyof typeof US_LABEL_ML>('tbsp');
  const n = Number(amount);
  const names = { tsp: '작은술 (teaspoon)', tbsp: '큰술 (tablespoon)', cup: '컵 (cup)' };
  return (
    <>
      <PageHeader title="계량" desc="숟가락과 컵을 mL 로 바꿉니다. 미국 영양표시 규정의 값을 씁니다." />
      <div className="flex flex-wrap items-end gap-3">
        <Field label="양">
          <input className="input !w-28" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="단위" group>
          <Segmented label="단위" value={unit} onChange={setUnit} options={(Object.keys(US_LABEL_ML) as (keyof typeof US_LABEL_ML)[]).map((u) => ({ value: u, label: names[u] }))} />
        </Field>
      </div>
      <p className="mt-4 text-lg">{Number.isFinite(n) && n >= 0 ? `${formatAmount(toMl(n, unit))} mL` : '숫자를 적어 주세요.'}</p>
      <Section title="기준 값">
        <KV
          rows={[
            ['작은술 1', '5 mL'],
            ['큰술 1', '15 mL'],
            ['컵 1', '240 mL'],
          ]}
        />
        <p className="faint mt-2 text-xs">
          출처: 미국 FDA 영양표시 규정 21 CFR 101.9(b)(5)(viii).{' '}
          <TextLink to="https://www.fda.gov/regulatory-information/search-fda-guidance-documents/guidance-industry-guidelines-determining-metric-equivalents-household-measures">FDA 안내 문서</TextLink>
        </p>
        <Note tone="warn">컵 크기는 나라와 레시피마다 다를 수 있습니다. 레시피에 컵 기준이 적혀 있으면 그 기준을 따라 주세요. 무게는 재료마다 밀도가 달라 부피로 바로 바꾸지 않습니다.</Note>
      </Section>
    </>
  );
}

function About() {
  return (
    <>
      <PageHeader title="안내" desc="Cooking Lab 이 지금 하는 일과 앞으로 할 일입니다." />
      <Section title="지금 되는 것">
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>레시피 적기, 고치기, 지우기</li>
          <li>이름, 태그, 가진 재료로 찾기와 즐겨찾기</li>
          <li>인분에 맞춰 재료 양 바꾸기</li>
          <li>요리 기록과 평점</li>
          <li>레시피 재료를 장보기 목록에 담고 산 것을 체크하기</li>
          <li>계량 단위 환산</li>
          <li>기록 파일로 내보내기와 불러오기, 저장 공간과 동기화 상태와 최근 문제를 보는 저장 상태 화면</li>
          <li>공개 레시피 둘러보기. 식품의약품안전처, 미국 NHLBI, 위키북스 요리책 자료입니다</li>
          <li>위키데이터의 여러 나라 요리 항목을 이름, 분류, 재료, 나라로 찾는 요리 사전</li>
          <li>구글 로그인과 자동 동기화, 회원 탈퇴. 로그인하지 않아도 모든 기능이 동작합니다</li>
        </ul>
      </Section>
      <Section title="앞으로">
        <Planned title="이메일 계정" phase="이메일 계정 서버 연결 뒤" items={['이메일 회원가입과 로그인', '가입 확인 메일']} />
      </Section>
    </>
  );
}

/** 재료를 요리 종류 색의 둥근 태그로 위쪽에 모아 보여 줍니다 */
function IngredientChips({ list, cuisine = '기타' }: { list: Ingredient[]; cuisine?: Cuisine }) {
  if (!list.length) return null;
  return (
    <div className="mb-1 flex flex-wrap items-center gap-1.5" aria-label="재료">
      <span className={`ing ${CUISINE_CLASS[cuisine]} font-medium`}>{cuisine}</span>
      {[...new Set(list.map((i) => shortName(i.name)))].map((name) => (
        <span key={name} className={`ing ${CUISINE_CLASS[cuisine]}`}>
          {name}
        </span>
      ))}
    </div>
  );
}
