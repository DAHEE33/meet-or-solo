// /matching 화면이 "체크인하기" 버튼 대신 실제 체크인 상태(어느 축제인지, 언제 만료되는지)를
// 보여주고 매칭 신청 전(IDLE)에 취소할 수 있게 하는 훅.
// docs/21_CHECKIN_MATCH_POOL_INTEGRATION_DESIGN.md 참고.

import { useCallback, useEffect, useRef, useState } from 'react';
import { checkinApi, type CurrentCheckinResponse } from '../api/checkin';

export type CurrentCheckinState =
  | { status: 'loading' }
  | { status: 'loaded'; checkin: CurrentCheckinResponse | null }
  | { status: 'error' };

/** 만료 직후 서버가 확실히 만료로 판정하도록 1초 늦게 다시 읽는다. */
const EXPIRY_REFRESH_MARGIN_MS = 1_000;
/**
 * 기기 시계가 서버보다 빠르면 만료 전에 다시 읽고, 서버는 같은 만료 시각을 돌려준다. 그때 바로
 * 다시 읽는 반복을 막는다.
 */
const MIN_EXPIRY_REFRESH_DELAY_MS = 5_000;
/** setTimeout이 받는 최대 지연(약 24.8일). 넘기면 바로 실행된다. */
const MAX_TIMEOUT_MS = 2_147_483_647;

/** 체크인 만료 시각에 맞춰 다시 읽기까지 기다릴 시간. 시각을 읽을 수 없으면 null이다. */
export function checkinExpiryRefreshDelayMs(expiresAt: string, nowMs: number): number | null {
  const expiresAtMs = new Date(expiresAt).getTime();
  if (!Number.isFinite(expiresAtMs)) return null;
  const delay = expiresAtMs - nowMs + EXPIRY_REFRESH_MARGIN_MS;
  return Math.min(Math.max(delay, MIN_EXPIRY_REFRESH_DELAY_MS), MAX_TIMEOUT_MS);
}

export function useCurrentCheckin() {
  const [state, setState] = useState<CurrentCheckinState>({ status: 'loading' });
  const [isCancelling, setIsCancelling] = useState(false);
  const mountedRef = useRef(true);

  /**
   * 체크인 상태를 다시 읽는다.
   *
   * 첫 조회가 아니면 `loading`으로 되돌리지 않는다. 되돌리면 갱신하는 순간 `currentCheckin`이
   * null이 되어 `MatchingConditionPage`의 `hasFestival`이 false로 떨어지고, "자동 매칭 신청"
   * 버튼이 잠깐 비활성화된다. 사용자에게는 버튼이 안 눌리는 것으로 보인다.
   */
  const refresh = useCallback(async () => {
    setState((previous) => (previous.status === 'loaded' ? previous : { status: 'loading' }));
    try {
      const checkin = await checkinApi.getCurrent();
      if (mountedRef.current) setState({ status: 'loaded', checkin });
    } catch {
      if (mountedRef.current) setState({ status: 'error' });
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void refresh();
    return () => { mountedRef.current = false; };
  }, [refresh]);

  /**
   * 탭이 다시 보일 때 체크인을 재조회한다.
   *
   * 체크인은 `checked_in_at + 1시간`이면 만료되는데, 이 훅이 mount 때 한 번만 조회하면 화면은
   * 계속 유효한 체크인이 있다고 믿는다. 그 상태에서 매칭을 신청하면 backend가 "해당 축제의
   * 유효한 체크인이 필요합니다"로 거절하고, 재신청 흐름에서는 그 실패가 화면에 드러나지 않아
   * 버튼이 먹통인 것처럼 보인다. `useMatchingSession`과 같은 신호를 쓴다.
   */
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState !== 'hidden') void refresh();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [refresh]);

  /**
   * 만료 시각이 되면 체크인을 다시 읽는다.
   *
   * 화면을 켜 둔 채 만료되면 탭 전환이 없어 위 재조회가 일어나지 않는다. 그러면 카드에 "체크인됨"이
   * 남고, 그 카드를 믿고 신청하면 backend가 거절한다.
   */
  const expiresAt = state.status === 'loaded' ? state.checkin?.expiresAt : undefined;
  useEffect(() => {
    if (!expiresAt) return undefined;
    const delay = checkinExpiryRefreshDelayMs(expiresAt, Date.now());
    if (delay === null) return undefined;
    const timer = window.setTimeout(() => void refresh(), delay);
    return () => window.clearTimeout(timer);
  }, [expiresAt, refresh]);

  const cancel = useCallback(async () => {
    if (isCancelling) return false;
    setIsCancelling(true);
    try {
      await checkinApi.cancelCurrent();
      setState({ status: 'loaded', checkin: null });
      return true;
    } catch {
      return false;
    } finally {
      setIsCancelling(false);
    }
  }, [isCancelling]);

  return { state, refresh, cancel, isCancelling };
}
