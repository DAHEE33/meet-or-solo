import { apiClient } from './apiClient';

export type DemoAvailability = { enabled: boolean };
/** token은 HttpOnly cookie로만 온다. body에는 다음 화면을 고를 상태만 있다. */
export type DemoSession = { memberStatus: string };

/** 심사용 체험 계정(docs/33 5.1, 5.3). */
export const demoApi = {
  availability: (signal?: AbortSignal) =>
    apiClient<DemoAvailability>('/api/auth/demo', { signal }),
  login: (deviceId: string) =>
    apiClient<DemoSession>('/api/auth/demo/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId }),
    }),
  /** [상태 초기화하기]. 같은 계정으로 매칭·상태방·체크인을 처음 상태로 되돌린다. */
  reset: () => apiClient<DemoSession>('/api/demo/reset', { method: 'POST' }),
};

/** 체험 로그인·초기화 뒤 이동할 화면. 프로필을 아직 입력하지 않았으면 입력부터 시작한다. */
export function demoLandingPath(memberStatus: string): string {
  return memberStatus === 'PROFILE_REQUIRED' ? '/signup' : '/';
}
