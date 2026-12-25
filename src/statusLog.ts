/**
 * 최근 문제 기록
 *
 * 저장 공간 부족, 동기화 오류, 충돌, 로그인 만료나 거절, 불러오기 실패를 이 브라우저에 20개까지 남깁니다.
 * 키는 cooking-lab:status-log 하나이고 계정 공간 밖에 둡니다. 동기화하지 않고 내보내기에도 넣지 않습니다.
 * 저장 공간이 가득 차 쓰지 못하면 이 탭이 열려 있는 동안 메모리에만 둡니다.
 */
import { createStatusLog } from './common';
import { APP } from './store';

export const STATUS_LOG_KEY = `${APP}:status-log`;

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    // 브라우저 설정으로 저장 공간을 아예 쓸 수 없으면 메모리에만 둡니다
    return null;
  }
}

export const statusLog = createStatusLog(STATUS_LOG_KEY, storage());

/** 저장 공간이 모자라 쓰지 못했다는 오류인지 봅니다 */
export const isQuotaError = (e: unknown) => e instanceof DOMException && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22);
