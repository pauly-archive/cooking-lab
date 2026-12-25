import { useState, type ChangeEvent } from 'react';
import { applyBackup, conflictBackup, conflictFile, exportFile, importQuestion, planSummary, readBackup, saveFile } from './backup';
import { statusLog } from './statusLog';

/**
 * 기록 내보내기, 불러오기, 충돌 사본 내려받기 버튼입니다. 파일은 pauly-archive 공통 백업 형식입니다.
 * 불러오기는 확인 창을 띄운 뒤 지금 기록을 충돌 사본으로 남기고 파일 기록을 키 단위로 합칩니다.
 */
export function BackupButtons({ conflict = true }: { conflict?: boolean }) {
  const [msg, setMsg] = useState('');
  // 불러오기 뒤 충돌 사본 버튼을 다시 그리려고 둡니다
  const [, setVersion] = useState(0);
  /** 실패는 알림과 함께 최근 문제에도 남깁니다 */
  const fail = (message: string) => {
    setMsg(message);
    statusLog.add('import', message);
  };

  const upload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    let text: string;
    try {
      text = await file.text();
    } catch {
      fail('기록 파일을 읽지 못했습니다.');
      return;
    }
    const r = readBackup(text);
    if (!r.ok) {
      fail(`기록 파일을 불러오지 못했습니다. ${r.error}`);
      return;
    }
    if (!window.confirm(importQuestion(r.plan))) {
      setMsg('불러오기를 그만두었습니다.');
      return;
    }
    let kept: boolean;
    try {
      kept = applyBackup(r.plan);
    } catch {
      fail('브라우저 저장 공간이 부족해 기록 파일을 불러오지 못했습니다. 지금 기록은 그대로 남아 있습니다.');
      return;
    }
    setVersion((v) => v + 1);
    setMsg(
      `불러왔습니다. ${planSummary(r.plan)}.` +
        (r.plan.dropped ? ` 모양이 맞지 않거나 이 앱이 쓰지 않는 항목 ${r.plan.dropped}개는 불러오지 않았습니다.` : '') +
        (kept ? ' 불러오기 전 기록은 충돌 사본으로 남겼습니다.' : ''),
    );
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="btn btn-sm" onClick={() => saveFile(exportFile())}>
        기록 내보내기
      </button>
      <label className="btn btn-sm cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--accent)]">
        기록 불러오기
        <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => void upload(e)} />
      </label>
      {conflict && conflictBackup() ? (
        <button type="button" className="btn btn-sm" onClick={() => { const f = conflictFile(); if (f) saveFile(f); }}>
          충돌 사본 내려받기
        </button>
      ) : null}
      <span role="status" aria-live="polite">{msg}</span>
    </div>
  );
}
