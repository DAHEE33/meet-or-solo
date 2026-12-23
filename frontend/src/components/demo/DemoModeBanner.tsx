import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { formatDemoRemaining, showsDemoBanner } from '../../utils/demoMode';
import DemoResetDialog from './DemoResetDialog';
import { useDemoInfo } from './useDemoInfo';

/**
 * 체험 계정의 모든 화면 맨 위에 붙는 띠(docs/33 5.3).
 *
 * 심사위원이 어느 화면에서 막혀도 바로 [상태 초기화하기]를 누를 수 있게 한다.
 */
export default function DemoModeBanner() {
  const { pathname } = useLocation();
  const visible = showsDemoBanner(pathname);
  const demo = useDemoInfo(visible);
  const [now, setNow] = useState(() => new Date());
  const [resetOpen, setResetOpen] = useState(false);

  useEffect(() => {
    if (!demo) return undefined;
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, [demo]);

  if (!demo) return null;

  return (
    <>
      <div className="flex items-center justify-between gap-2 bg-ink px-4 py-2 text-[12px] text-white">
        <span className="min-w-0 truncate">
          <strong className="font-bold">체험 모드</strong>
          <span className="text-white/70"> · {formatDemoRemaining(demo.expiresAt, now)}</span>
        </span>
        <button
          type="button"
          onClick={() => setResetOpen(true)}
          className="shrink-0 rounded-full bg-white/15 px-3 py-1 font-semibold text-white"
        >
          상태 초기화하기
        </button>
      </div>
      <DemoResetDialog open={resetOpen} onClose={() => setResetOpen(false)} />
    </>
  );
}
