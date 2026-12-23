import { useState } from 'react';
import { demoApi, demoLandingPath } from '../../api/demo';

type DemoResetDialogProps = {
  open: boolean;
  onClose: () => void;
  /** 테스트에서 페이지 이동을 대신한다. */
  navigate?: (path: string) => void;
};

/**
 * [상태 초기화하기] 확인(docs/33 5.3).
 *
 * 서버가 새 체험 계정을 발급하므로 전체 페이지를 다시 불러온다. 화면마다 들고 있던 이전 계정의
 * 상태(매칭·체크인·알림 연결)를 하나씩 비우지 않아도 된다.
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
          진행 중인 매칭과 체크인, 입력한 프로필이 모두 지워지고 처음 상태로 돌아가요.
          프로필 입력부터 다시 시작해요.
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
