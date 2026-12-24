import { useState } from 'react';
import { demoApi, demoLandingPath } from '../../api/demo';
import { markDemoResetDone } from '../../utils/demoMode';

type DemoResetDialogProps = {
  open: boolean;
  onClose: () => void;
  /** 테스트에서 페이지 이동을 대신한다. */
  navigate?: (path: string) => void;
};

/**
 * [상태 초기화하기] 확인(docs/33 5.3).
 *
 * 계정과 프로필은 그대로 두고 매칭·상태방·체크인만 처음으로 되돌린다. 끝나면 전체 페이지를 다시
 * 불러온다. 화면마다 들고 있던 매칭·체크인·알림 상태를 하나씩 비우지 않아도 된다. 새 페이지의 체험 띠가
 * 완료 안내를 띄운다.
 */
export default function DemoResetDialog({ open, onClose, navigate = (path) => window.location.assign(path) }: DemoResetDialogProps) {
  const [resetting, setResetting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!open) return null;

  const reset = async () => {
    setResetting(true);
    setErrorMessage(null);
    try {
      const session = await demoApi.reset();
      markDemoResetDone();
      navigate(demoLandingPath(session.memberStatus));
    } catch (error) {
      setErrorMessage(error instanceof Error && error.message ? error.message : '초기화하지 못했어요. 잠시 후 다시 시도해 주세요.');
      setResetting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 sm:items-center sm:p-5">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="demo-reset-title"
        className="w-full max-w-[430px] rounded-t-3xl bg-white p-5 sm:rounded-3xl"
      >
        <h2 id="demo-reset-title" className="text-[18px] font-bold text-ink">상태를 초기화할까요?</h2>
        <p className="mt-2 text-[14px] leading-relaxed text-ink/70">
          진행 중인 매칭과 상태방, 체크인이 모두 정리되고 대기시간도 처음으로 돌아가요.
          바로 다시 매칭할 수 있고, 프로필은 그대로 유지돼요.
        </p>
        {errorMessage && (
          <p role="alert" className="mt-4 rounded-2xl bg-coral/10 px-4 py-3 text-sm text-coral">
            {errorMessage}
          </p>
        )}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={resetting}
            className="h-12 rounded-2xl border border-line text-[14px] font-semibold text-ink/60"
          >
            취소
          </button>
          <button
            type="button"
            onClick={reset}
            disabled={resetting}
            className="h-12 rounded-2xl bg-coral text-[14px] font-bold text-white disabled:opacity-60"
          >
            {resetting ? '초기화하는 중...' : '초기화하기'}
          </button>
        </div>
      </section>
    </div>
  );
}
