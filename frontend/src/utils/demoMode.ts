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
