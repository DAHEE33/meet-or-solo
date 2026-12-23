import { useEffect, useState } from 'react';
import { buildApiUrl } from '../../api/apiClient';

export type DemoInfo = { expiresAt: string };

/**
 * 지금 로그인한 계정이 체험자인지. 체험자가 아니거나 로그인 전이면 `null`이다.
 *
 * `apiClient`를 쓰지 않는다. `apiClient`는 401에서 로그인 화면으로 보내는데, 이 조회는 모든
 * 화면의 띠가 부르므로 로그인 전 화면에서 그 경로를 타면 안 된다(`api/session.ts`와 같은 이유).
 *
 * 한 번 읽은 값을 모든 화면이 함께 쓴다. 체험 계정이 바뀌는 경로(체험 로그인·상태 초기화·
 * 로그아웃)는 모두 전체 페이지를 다시 불러오므로 값이 낡지 않는다.
 */
let cached: Promise<DemoInfo | null> | null = null;

function loadDemoInfo(): Promise<DemoInfo | null> {
  if (!cached) {
    cached = fetch(buildApiUrl('/api/members/me'), {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    })
      .then(async (response) => {
        if (!response.ok) {
          // 로그인 전이거나 일시적 실패다. 다음 화면에서 다시 읽는다.
          cached = null;
          return null;
        }
        const body = (await response.json().catch(() => null)) as { data?: { demo?: DemoInfo | null } } | null;
        return body?.data?.demo ?? null;
      })
      .catch(() => {
        cached = null;
        return null;
      });
  }
  return cached;
}

export function useDemoInfo(active: boolean): DemoInfo | null {
  const [info, setInfo] = useState<DemoInfo | null>(null);
  useEffect(() => {
    if (!active) return undefined;
    let alive = true;
    loadDemoInfo().then((loaded) => {
      if (alive) setInfo(loaded);
    });
    return () => {
      alive = false;
    };
  }, [active]);
  return active ? info : null;
}
