/** 체험 모드 띠에 보일 남은 시간. 1시간 미만은 분 단위로 보인다. */
export function formatDemoRemaining(expiresAt: string, now: Date): string {
  const remainingMs = new Date(expiresAt).getTime() - now.getTime();
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) return '곧 만료';
  const minutes = Math.floor(remainingMs / 60_000);
  if (minutes < 60) return `${Math.max(minutes, 1)}분 남음`;
  return `${Math.floor(minutes / 60)}시간 남음`;
}

/** 로그인·가입 화면에서는 띠를 보이지 않는다. 아직 체험을 시작하지 않은 화면이다. */
const HIDDEN_PATHS = ['/login', '/signup', '/admin'];

export function showsDemoBanner(pathname: string): boolean {
  return !HIDDEN_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

const RESET_DONE_KEY = 'meet-or-solo:demo-reset-done';

type FlagStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function sessionStore(): FlagStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * [상태 초기화하기]는 끝나면 페이지를 새로 불러온다. 새 페이지에서 완료 안내를 띄우도록 표시를 남긴다.
 * 저장소를 못 쓰면 안내만 빠지고 초기화는 그대로 된다.
 */
export function markDemoResetDone(storage: FlagStorage | null = sessionStore()): void {
  try {
    storage?.setItem(RESET_DONE_KEY, '1');
  } catch {
    // 안내만 빠진다.
  }
}

/** 표시가 있으면 지우고 true를 돌려준다. 새로고침하면 안내가 다시 뜨지 않는다. */
export function takeDemoResetDone(storage: FlagStorage | null = sessionStore()): boolean {
  try {
    if (storage?.getItem(RESET_DONE_KEY) !== '1') return false;
    storage.removeItem(RESET_DONE_KEY);
    return true;
  } catch {
    return false;
  }
}
