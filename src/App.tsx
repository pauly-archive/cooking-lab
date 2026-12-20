import { useMemo, useState } from 'react';
import { Link, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { Layout } from './Layout';
import { SyncPage } from './SyncPage';
import { isArrayOf, newId, useStored } from './store';
import { Field, KV, Note, PageHeader, Planned, Section, Segmented, Tag, TagList, TextLink } from './ui';
import {
  allTags,
  formatAmount,
  ingredientToLine,
  isLog,
  isRecipe,
  matchesIngredients,
  matchesText,
  parseIngredientLine,
  scaleIngredients,
  toMl,
  US_LABEL_ML,
  type CookLog,
  type Recipe,
} from './recipes';

const NAV = [
  { to: '/', label: '레시피' },
  { to: '/new', label: '새 레시피' },
  { to: '/log', label: '요리 기록' },
  { to: '/units', label: '계량' },
  { to: '/sync', label: '동기화' },
  { to: '/about', label: '안내' },
];

const today = () => new Date().toISOString().slice(0, 10);

export function App() {
  const [recipes, setRecipes] = useStored<Recipe[]>('recipes', [], isArrayOf(isRecipe));
  const [logs, setLogs] = useStored<CookLog[]>('logs', [], isArrayOf(isLog));
  const upsert = (r: Recipe) => setRecipes((list) => (list.some((x) => x.id === r.id) ? list.map((x) => (x.id === r.id ? r : x)) : [r, ...list]));
  const remove = (id: string) => {
    setRecipes((list) => list.filter((x) => x.id !== id));
    setLogs((list) => list.filter((l) => l.recipeId !== id));
  };
  const toggleFav = (id: string) => setRecipes((list) => list.map((x) => (x.id === id ? { ...x, fav: !x.fav } : x)));
  const addLog = (l: CookLog) => setLogs((list) => [l, ...list]);
  const removeLog = (id: string) => setLogs((list) => list.filter((l) => l.id !== id));

  return (
    <Layout title="Cooking Lab" nav={NAV}>
      <Routes>
        <Route path="/" element={<RecipeList recipes={recipes} logs={logs} toggleFav={toggleFav} />} />
        <Route path="/new" element={<RecipeForm onSave={upsert} />} />
        <Route path="/r/:id" element={<RecipeDetail recipes={recipes} logs={logs} toggleFav={toggleFav} remove={remove} addLog={addLog} />} />
        <Route path="/r/:id/edit" element={<EditRoute recipes={recipes} onSave={upsert} />} />
        <Route path="/log" element={<LogPage recipes={recipes} logs={logs} removeLog={removeLog} />} />
        <Route path="/units" element={<UnitsPage />} />
        <Route path="/sync" element={<SyncPage />} />
        <Route path="/about" element={<About />} />
        <Route path="*" element={<p className="muted">없는 화면입니다. <TextLink to="/">레시피로 돌아가기</TextLink></p>} />
      </Routes>
    </Layout>
  );
}

function RecipeList({ recipes, logs, toggleFav }: { recipes: Recipe[]; logs: CookLog[]; toggleFav: (id: string) => void }) {
  const [text, setText] = useState('');
  const [have, setHave] = useState('');
  const [tag, setTag] = useState('');
  const [favOnly, setFavOnly] = useState(false);
  const tags = useMemo(() => allTags(recipes), [recipes]);
  const shown = recipes.filter((r) => matchesText(r, text) && matchesIngredients(r, have) && (!tag || r.tags.includes(tag)) && (!favOnly || r.fav));
  const cooked = (id: string) => logs.filter((l) => l.recipeId === id).length;

  return (
    <>
      <PageHeader
        title="내 레시피"
        desc="직접 적은 레시피를 이름, 태그, 가진 재료로 찾습니다. 레시피는 이 브라우저에만 저장됩니다."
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
              <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="예: 찌개" />
            </Field>
            <Field label="가진 재료 (쉼표나 띄어쓰기로 구분)">
              <input className="input" value={have} onChange={(e) => setHave(e.target.value)} placeholder="예: 달걀, 양파" />
            </Field>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" checked={favOnly} onChange={(e) => setFavOnly(e.target.checked)} /> 즐겨찾기만
            </label>
            {tags.length ? (
              <Segmented size="sm" label="태그" value={tag} onChange={setTag} options={[{ value: '', label: '전체' }, ...tags.map((t) => ({ value: t, label: t }))]} />
            ) : null}
          </div>
          <p className="faint mt-3 text-xs">
            {recipes.length}개 중 {shown.length}개
          </p>
          <ul className="mt-2 divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {shown.map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <Link to={`/r/${r.id}`} className="font-medium hover:underline">
                    {r.title}
                  </Link>
                  <p className="faint truncate text-xs">
                    {r.servings}인분, 재료 {r.ingredients.length}가지{cooked(r.id) ? `, ${cooked(r.id)}번 요리함` : ''}
                  </p>
                </div>
                <TagList>
                  {r.tags.slice(0, 3).map((t) => (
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

function NotFound() {
  return (
    <p className="muted">
      레시피를 찾지 못했습니다. <TextLink to="/">목록으로</TextLink>
    </p>
  );
}

function RecipeForm({ initial, onSave }: { initial?: Recipe; onSave: (r: Recipe) => void }) {
  const nav = useNavigate();
  const [title, setTitle] = useState(initial?.title ?? '');
  const [servings, setServings] = useState(String(initial?.servings ?? 2));
  const [ing, setIng] = useState(initial ? initial.ingredients.map(ingredientToLine).join('\n') : '');
  const [steps, setSteps] = useState(initial ? initial.steps.join('\n') : '');
  const [tags, setTags] = useState(initial ? initial.tags.join(', ') : '');
  const [memo, setMemo] = useState(initial?.memo ?? '');
  const [err, setErr] = useState('');

  const submit = () => {
    const n = Number(servings);
    if (!title.trim()) return setErr('이름을 적어 주세요.');
    if (!Number.isFinite(n) || n <= 0) return setErr('인분은 0보다 큰 숫자로 적어 주세요.');
    const r: Recipe = {
      id: initial?.id ?? newId(),
      title: title.trim(),
      servings: n,
      ingredients: ing.split('\n').map(parseIngredientLine).filter((x) => x !== null),
      steps: steps
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      tags: [...new Set(tags.split(',').map((t) => t.trim()).filter(Boolean))],
      memo: memo.trim(),
      fav: initial?.fav ?? false,
      createdAt: initial?.createdAt ?? today(),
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
        <Field label="태그 (쉼표로 구분)">
          <input className="input" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="예: 한식, 국물" />
        </Field>
        <Field label="메모">
          <textarea className="input min-h-20" value={memo} onChange={(e) => setMemo(e.target.value)} />
        </Field>
        {err ? <Note tone="warn">{err}</Note> : null}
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

function RecipeDetail({
  recipes,
  logs,
  toggleFav,
  remove,
  addLog,
}: {
  recipes: Recipe[];
  logs: CookLog[];
  toggleFav: (id: string) => void;
  remove: (id: string) => void;
  addLog: (l: CookLog) => void;
}) {
  const { id } = useParams();
  const nav = useNavigate();
  const r = recipes.find((x) => x.id === id);
  const [servings, setServings] = useState<number | null>(null);
  const [date, setDate] = useState(today());
  const [rating, setRating] = useState(3);
  const [note, setNote] = useState('');
  if (!r) return <NotFound />;
  const target = servings ?? r.servings;
  const scaled = scaleIngredients(r.ingredients, r.servings, target);
  const mine = logs.filter((l) => l.recipeId === r.id);

  return (
    <>
      <PageHeader
        title={r.title}
        desc={r.memo || undefined}
        actions={
          <>
            <button type="button" className="btn" aria-pressed={r.fav} onClick={() => toggleFav(r.id)}>
              {r.fav ? '즐겨찾기 해제' : '즐겨찾기'}
            </button>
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
        }
      />
      {r.tags.length ? (
        <TagList>
          {r.tags.map((t) => (
            <Tag key={t}>{t}</Tag>
          ))}
        </TagList>
      ) : null}
      <div className="mt-4 grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Section
          title="재료"
          aside={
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
          {target !== r.servings ? <p className="faint mb-2 text-xs">원래 {r.servings}인분 기준에서 바꾼 양입니다.</p> : null}
          <ul className="space-y-1 text-sm">
            {scaled.map((i, k) => (
              <li key={k} className="flex justify-between gap-3 border-b border-[var(--border)] py-1">
                <span>{i.name}</span>
                <span className="muted whitespace-nowrap">{i.amount === null ? '' : `${formatAmount(i.amount)} ${i.unit}`}</span>
              </li>
            ))}
          </ul>
        </Section>
        <Section title="순서">
          <ol className="list-decimal space-y-2 pl-5 text-sm leading-6">
            {r.steps.map((s, k) => (
              <li key={k}>{s}</li>
            ))}
          </ol>
        </Section>
      </div>
      <Section title="요리 기록 남기기">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="날짜">
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="평점">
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
        <Field label="단위">
          <Segmented value={unit} onChange={setUnit} options={(Object.keys(US_LABEL_ML) as (keyof typeof US_LABEL_ML)[]).map((u) => ({ value: u, label: names[u] }))} />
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
          <TextLink to="https://www.fda.gov/food/guidance-documents-regulatory-information-topic/guidance-industry-guidelines-determining-metric-equivalents-household-measures">FDA 안내 문서</TextLink>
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
          <li>계량 단위 환산</li>
          <li>기록 파일로 내보내기와 불러오기</li>
          <li>Google 로그인 뒤 서버로 올리기와 받기. 로그인하지 않아도 모든 기능이 동작합니다</li>
        </ul>
      </Section>
      <Section title="앞으로">
        <Planned title="자동 동기화" phase="공통 백엔드 pauly-api 연결 다음 단계" items={['저장할 때 자동으로 올리기', '여러 기기의 변경을 합치기']} />
      </Section>
    </>
  );
}
