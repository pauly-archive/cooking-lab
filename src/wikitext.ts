/**
 * 위키북스 요리책 문서의 위키 문법에서 재료, 순서, 참고를 뽑습니다.
 *
 * 수집 스크립트 scripts/fetch-wikibooks-recipes.mjs 가 씁니다. 화면과 떨어진 순수 함수만 둡니다.
 * 테스트는 wikitext.test.ts 에 있습니다.
 */

export interface WikiIngredient {
  text: string;
  /** 원문의 소제목. 예: Carrot namul */
  group?: string;
}

export interface WikiRecipe {
  /** 원문 요약 틀의 인분. 없으면 null */
  servings: number | null;
  /** 원문 요약 틀의 전체 시간 글. 없으면 빈 글 */
  time: string;
  ingredients: WikiIngredient[];
  /** 소제목이 있으면 `소제목: 내용` 모양으로 붙입니다 */
  steps: string[];
  notes: string[];
}

/** 링크, 틀, 굵게, 주석 같은 문법을 지우고 읽을 글만 남깁니다 */
export function cleanWikitext(input: string): string {
  let s = input
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<ref[^>]*\/>/gi, '')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '');
  // 파일과 그림 링크는 설명 속 링크까지 함께 지웁니다
  for (let i = 0; i < 5 && /\[\[(?:File|Image):/i.test(s); i++) s = s.replace(/\[\[(?:File|Image):(?:[^[\]]|\[\[[^\]]*\]\])*\]\]/gi, '');
  for (let i = 0; i < 5 && /\{\{/.test(s); i++) s = s.replace(/\{\{[^{}]*\}\}/g, '');
  s = s
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, (_, label: string) => label.replace(/^Cookbook:/, ''))
    .replace(/\[https?:\/\/[^\s\]]+\s+([^\]]+)\]/g, '$1')
    .replace(/\[https?:\/\/[^\s\]]+\]/g, '')
    .replace(/'{2,}/g, '')
    // 줄바꿈 태그로 나눈 내용은 쉼표로 이어 붙입니다. 예: Prep: 10 minutes<br>Cooking: 1 hour
    .replace(/\s*<br\s*\/?>\s*/gi, ', ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');
  return s.replace(/\s+/g, ' ').trim();
}

const SECTION_INGREDIENTS = /^ingredients?$/;
const SECTION_STEPS = /^(procedure|directions|method|preparation|instructions|steps)$/;
const SECTION_NOTES = /^(notes|tips|variations|warnings?)/;
/** ; 로 시작하는 줄이나 굵은 글씨만 있는 줄은 그 아래 재료와 순서의 소제목입니다 */
const LABEL_LINE = /^(?:;\s*(.+)|'''([^']+)'''\s*:?)$/;

export function parseRecipe(text: string): WikiRecipe {
  const summary = /\{\{\s*recipe ?summary([\s\S]*?)\}\}/i.exec(text)?.[1] ?? '';
  const param = (key: string) => new RegExp(`\\|\\s*${key}\\s*=\\s*([^|\\n}]*)`, 'i').exec(summary)?.[1]?.trim() ?? '';
  const servingsText = param('servings');
  const recipe: WikiRecipe = {
    servings: /^\d+$/.test(servingsText) ? Number(servingsText) : null,
    time: cleanWikitext(param('time')),
    ingredients: [],
    steps: [],
    notes: [],
  };
  let section = '';
  let sub: string[] = [];
  let label = '';
  // #* 나 #: 로 시작하는 보충 줄은 바로 앞 단계에 이어 붙입니다
  let lastStep = -1;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const heading = /^(={2,4})\s*(.*?)\s*\1$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      const name = cleanWikitext(heading[2]);
      if (level === 2) {
        section = name.toLowerCase();
        sub = [];
      } else {
        sub = sub.slice(0, level - 3);
        sub[level - 3] = name;
      }
      label = '';
      lastStep = -1;
      continue;
    }
    const inIngredients = SECTION_INGREDIENTS.test(section);
    const inSteps = SECTION_STEPS.test(section);
    const labelLine = LABEL_LINE.exec(line);
    if (labelLine && (inIngredients || inSteps)) {
      label = cleanWikitext(labelLine[1] ?? labelLine[2]).replace(/:$/, '').trim();
      continue;
    }
    const group = [...sub.filter(Boolean), label].filter(Boolean).join(', ');
    if (inIngredients && line.startsWith('*')) {
      const t = cleanWikitext(line.replace(/^\*+/, ''));
      if (t) recipe.ingredients.push(group ? { text: t, group } : { text: t });
    } else if (inSteps && /^#+[*:]/.test(line)) {
      const t = cleanWikitext(line.replace(/^#+[*:]+/, ''));
      if (t && lastStep >= 0) recipe.steps[lastStep] += ' ' + t;
    } else if (inSteps && line.startsWith('#')) {
      const t = cleanWikitext(line.replace(/^#+/, ''));
      if (t) {
        recipe.steps.push(group ? `${group}: ${t}` : t);
        lastStep = recipe.steps.length - 1;
      }
    } else if (SECTION_NOTES.test(section) && line.startsWith('*')) {
      const t = cleanWikitext(line.replace(/^\*+/, ''));
      if (t) recipe.notes.push(t);
    }
  }
  return recipe;
}

/** 문서 제목으로 레시피 ID를 만듭니다. 예: Cookbook:Cabbage Kimchi → wb-cabbage-kimchi */
export const wikibooksId = (title: string) =>
  'wb-' +
  title
    .replace(/^Cookbook:/, '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
