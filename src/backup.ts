/**
 * 기록 파일: 내보내기, 가져오기, 충돌 사본
 *
 * 파일은 pauly-archive 공통 백업 형식입니다(src/common.ts). 예전 내보내기 파일과 예전 충돌 백업 { app, exportedAt, data } 도 계속 읽습니다.
 * data 는 동기화가 서버에 올리는 것과 같은 기록이고, 지금 보고 있는 저장 공간(로그인한 계정 공간 또는 로그인 전 공간)만 담습니다.
 * 가져오기는 지금 기록을 충돌 사본으로 남긴 뒤 키 단위로 합칩니다. 같은 키는 파일이 이기고 나머지 키는 그대로 둡니다.
 */
import { backupFileName, backupText, makeBackup, parseBackup } from './common';
import { isLog, isRecipe } from './recipes';
import { isShoppingItem } from './shopping';
import { APP, isObj, isStr, mergeLocal, recordPrefix, records } from './store';

/** 키마다 기존 검사 함수입니다. 모두 목록이라 항목마다 검사하고 모양이 맞지 않는 항목만 버립니다 */
const ITEM_RULES: Record<string, (x: unknown) => boolean> = {
  recipes: isRecipe,
  logs: isLog,
  'fav-public': isStr,
  shopping: isShoppingItem,
};
/** 확인 창과 알림에 쓰는 키 이름 */
export const KEY_NAMES: Record<string, string> = { recipes: '내 레시피', logs: '요리 기록', 'fav-public': '즐겨찾기', shopping: '장보기' };

/** 예전 내보내기 파일과 예전 충돌 백업은 { app: 'cooking-lab', exportedAt, data } 모양입니다 */
export const legacyData = (raw: Record<string, unknown>) => (raw.app === APP && isObj(raw.data) ? raw.data : null);

const backupKey = () => recordPrefix() + 'conflict-backup';

/** 충돌을 풀거나 파일을 가져오기 전에 지금 기록을 이 저장 공간의 충돌 사본으로 남깁니다. 사본은 하나만 두고 새 사본이 이전 사본을 바꿉니다 */
export function preserve(data: Record<string, unknown>) {
  localStorage.setItem(backupKey(), backupText(makeBackup(APP, data, 'conflict-backup')));
}
export const conflictBackup = () => localStorage.getItem(backupKey());
export const removeConflictBackup = () => localStorage.removeItem(backupKey());

export interface SavedFile {
  name: string;
  text: string;
}

export function exportFile(now = new Date()): SavedFile {
  return { name: backupFileName(APP, 'export', now), text: backupText(makeBackup(APP, records(), 'export', now)) };
}

/** 충돌 사본을 공통 형식 파일로 돌려줍니다. 예전 형식으로 남은 사본도 바꿔 줍니다. 파일 이름의 날짜는 사본을 남긴 날입니다 */
export function conflictFile(): SavedFile | null {
  const raw = conflictBackup();
  if (!raw) return null;
  const r = parseBackup(raw, APP, legacyData);
  const at = r.ok && r.exportedAt && !Number.isNaN(Date.parse(r.exportedAt)) ? new Date(r.exportedAt) : new Date();
  // 읽지 못하는 사본도 지우지 않고 받은 그대로 내려받게 합니다
  if (!r.ok) return { name: backupFileName(APP, 'conflict-backup', at), text: raw };
  return { name: backupFileName(APP, 'conflict-backup', at), text: backupText(makeBackup(APP, r.data, 'conflict-backup', at)) };
}

export interface ImportPlan {
  /** 검사를 통과한 기록 */
  data: Record<string, unknown>;
  /** 모양이 맞지 않거나 이 앱이 쓰지 않아 버린 항목 수 */
  dropped: number;
  legacy: boolean;
  exportedAt: string | null;
}

export type ReadResult = { ok: true; plan: ImportPlan } | { ok: false; error: string };

/** 파일을 읽고 값 모양을 검사합니다. 아직 아무것도 바꾸지 않습니다 */
export function readBackup(text: string): ReadResult {
  const r = parseBackup(text, APP, legacyData);
  if (!r.ok) return r;
  const data: Record<string, unknown> = {};
  let dropped = 0;
  for (const [key, value] of Object.entries(r.data)) {
    const rule = ITEM_RULES[key];
    if (!rule || !Array.isArray(value)) {
      dropped += 1;
      continue;
    }
    const kept = value.filter(rule);
    dropped += value.length - kept.length;
    data[key] = kept;
  }
  if (!Object.keys(data).length) return { ok: false, error: '파일에 불러올 기록이 없습니다.' };
  return { ok: true, plan: { data, dropped, legacy: r.legacy, exportedAt: r.exportedAt } };
}

/** 예: 내 레시피 3개, 요리 기록 5개 */
export function planSummary(plan: ImportPlan): string {
  return Object.entries(plan.data)
    .map(([k, v]) => `${KEY_NAMES[k] ?? k} ${Array.isArray(v) ? v.length : 1}개`)
    .join(', ');
}

/** 불러오기 확인 창의 글입니다 */
export function importQuestion(plan: ImportPlan, hasBackup = !!conflictBackup()): string {
  return [
    `이 파일의 기록을 불러옵니다. ${planSummary(plan)}.`,
    '같은 항목은 파일 내용으로 바뀌고 나머지 기록은 그대로 둡니다. 지금 기록은 충돌 사본으로 남기며 충돌 사본 내려받기로 받을 수 있습니다.',
    hasBackup ? '이미 있던 충돌 사본은 새 사본으로 바뀝니다.' : '',
    plan.dropped ? `모양이 맞지 않거나 이 앱이 쓰지 않는 항목 ${plan.dropped}개는 불러오지 않습니다.` : '',
    '불러올까요?',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * 지금 기록을 충돌 사본으로 남긴 뒤 파일 기록을 합칩니다. 사본을 남겼으면 true 를 돌려줍니다.
 * 저장 공간이 모자라 사본이나 기록을 쓰지 못하면 기록을 바꾸지 않고 오류를 던집니다.
 */
export function applyBackup(plan: ImportPlan): boolean {
  const current = records();
  // 지금 기록이 비어 있으면 남길 것이 없으므로 이전 충돌 사본을 그대로 둡니다
  const kept = Object.keys(current).length > 0;
  if (kept) preserve(current);
  mergeLocal(plan.data);
  return kept;
}

/** 글을 파일로 내려받습니다 */
export function saveFile(file: SavedFile) {
  const url = URL.createObjectURL(new Blob([file.text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
