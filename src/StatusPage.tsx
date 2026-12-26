import { useEffect, useState } from 'react';
import { BackupButtons } from './BackupButtons';
import { APP } from './store';
import { formatBytes, minutesLeft, STATUS_KIND_NAMES, STORAGE_LIMIT_BYTES, storageUsage, totalBytes, type StatusEvent, type UsageRow } from './common';
import { STATUS } from './LoginPage';
import { statusLog } from './statusLog';
import { syncNow, tokenExp, useCloud } from './sync';
import { KV, PageHeader, Section, TextLink } from './ui';

/** 브라우저 저장 공간을 읽지 못하면 null 입니다. 사생활 보호 설정으로 저장 공간을 막은 브라우저에서도 화면은 그대로 엽니다 */
function readUsage(): UsageRow[] | null {
  try {
    return storageUsage(localStorage);
  } catch {
    return null;
  }
}

function useStatusLog(): StatusEvent[] {
  const [list, setList] = useState(() => statusLog.list());
  useEffect(() => statusLog.subscribe(() => setList(statusLog.list())), []);
  return list;
}

/** 남은 시간과 사용량을 30초마다 다시 셉니다 */
function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

const time = (ms: number) => new Date(ms).toLocaleString('ko-KR');

/** 저장 공간, 동기화, 최근 문제, 기록 파일을 한곳에서 봅니다 */
export function StatusPage() {
  const now = useNow();
  return (
    <div className="max-w-3xl">
      <PageHeader title="저장 상태" desc="이 브라우저에 저장한 기록과 동기화 상태와 최근 문제를 한곳에서 봅니다." />
      <StorageSection />
      <SyncSection now={now} />
      <ProblemSection />
      <Section title="기록 파일">
        <p className="muted mb-2 text-sm">지금 보고 있는 기록을 파일로 내보내거나 불러옵니다. 불러오기 전에 지금 기록은 충돌 사본으로 남깁니다.</p>
        <BackupButtons />
      </Section>
    </div>
  );
}

function StorageSection() {
  const rows = readUsage();
  if (!rows)
    return (
      <Section title="브라우저 저장 공간">
        <p className="muted text-sm">이 브라우저의 저장 공간을 읽지 못했습니다. 브라우저 설정에서 사이트 데이터 저장을 막았는지 확인해 주세요.</p>
      </Section>
    );
  const total = totalBytes(rows);
  const percent = (total / STORAGE_LIMIT_BYTES) * 100;
  return (
    <Section title="브라우저 저장 공간">
      <p className="muted mb-2 text-sm">같은 주소의 앱들이 브라우저 저장 공간을 함께 씁니다. 보통 주소마다 약 5 MiB 입니다. 다른 앱의 기록은 여기서 보여 주기만 하고 지우지 않습니다.</p>
      <table className="table-ml">
        <caption className="sr-only">pauly-archive.github.io 의 앱별 브라우저 저장 공간 사용량</caption>
        <thead>
          <tr>
            <th scope="col">앱</th>
            <th scope="col" className="text-right">키</th>
            <th scope="col" className="text-right">크기</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.app} className={r.app === APP ? 'font-semibold' : undefined}>
              <th scope="row" className={`border-[var(--border)] text-[var(--fg)] ${r.app === APP ? 'font-semibold' : 'font-normal'}`}>
                {r.app}
                {r.app === APP ? ' (이 앱)' : ''}
              </th>
              <td className="text-right tabular-nums">{r.keys}</td>
              <td className="text-right tabular-nums">{formatBytes(r.bytes)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className="border-[var(--border)]">
              합계
            </th>
            <td className="text-right tabular-nums">{rows.reduce((s, r) => s + r.keys, 0)}</td>
            <td className="text-right tabular-nums">
              {formatBytes(total)}, 약 5 MiB 의 {percent < 0.1 && total > 0 ? '0.1% 미만' : `${percent.toFixed(1)}%`}
            </td>
          </tr>
        </tfoot>
      </table>
      <p className="faint mt-2 text-xs">크기는 키와 값의 글자 수를 글자마다 2바이트로 센 어림값입니다. 정확한 한도는 브라우저마다 다릅니다.</p>
    </Section>
  );
}

function SyncSection({ now }: { now: number }) {
  const { enabled, email, status, error, lastSyncedAt } = useCloud();
  const left = enabled ? minutesLeft(tokenExp(), now) : null;
  const loggedIn = enabled && left !== null && status !== 'reconnect';
  const statusText = status === 'reconnect' ? '로그인이 끝났습니다. 로그인 화면에서 다시 연결해 주세요.' : (STATUS[status] ?? '');
  return (
    <Section title="동기화">
      <KV
        rows={[
          ['상태', statusText],
          ['연결된 계정', enabled ? email || '이메일 정보 없음' : '없음'],
          ['마지막 동기화', lastSyncedAt ? time(lastSyncedAt) : '없음'],
          ['로그인 남은 시간', loggedIn ? `약 ${left}분` : enabled ? '로그인이 끝났습니다' : '로그인하지 않았습니다'],
        ]}
      />
      <div aria-live="polite">{error ? <p className="mt-2 text-sm text-[var(--bad)]">{error}</p> : null}</div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        {loggedIn ? (
          <button type="button" className="btn btn-sm" disabled={status === 'syncing'} onClick={() => void syncNow()}>
            지금 동기화
          </button>
        ) : null}
        <TextLink to="/login">{enabled ? '로그인 화면' : '로그인하러 가기'}</TextLink>
      </div>
      <p className="faint mt-2 text-xs">로그인은 이 탭에서만 이어지고 탭을 닫거나 토큰이 만료되면 풀립니다. 남은 시간은 Google 로그인 토큰에 적힌 만료 시각으로 셉니다.</p>
    </Section>
  );
}

function ProblemSection() {
  const list = useStatusLog();
  return (
    <Section
      title="최근 문제"
      aside={
        <button type="button" className="btn btn-sm" disabled={!list.length} onClick={() => statusLog.clear()}>
          비우기
        </button>
      }
    >
      <p className="muted mb-2 text-sm">저장 공간 부족, 동기화 오류, 충돌, 로그인 만료, 불러오기 실패를 이 브라우저에 최근 20개까지 남깁니다. 서버로 보내지 않습니다.</p>
      {list.length ? (
        <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)] text-sm">
          {list.map((e, i) => (
            <li key={`${e.at}-${i}`} className="py-1.5">
              <span className="faint mr-2 text-xs tabular-nums">{time(e.at)}</span>
              <span className="mr-2 font-medium">{STATUS_KIND_NAMES[e.kind]}</span>
              <span>{e.message}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="faint text-sm">최근 문제가 없습니다.</p>
      )}
    </Section>
  );
}
