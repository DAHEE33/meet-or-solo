import { useEffect } from 'react';
import { X } from 'lucide-react';

/** 입장 안내(docs/33 5.4). 로그인 화면에서는 [체험 시작하기], 마이페이지에서는 다시 보기로 쓴다. */
export const DEMO_GUIDE_ITEMS = [
  '심사 기간에만 제공되는 체험용 계정이에요. 만든 뒤 24시간이 지나면 자동으로 만료돼요.',
  '축제 현장에 있지 않아도 체크인할 수 있어요.',
  '매칭을 신청하면 가상 참가자가 희망 인원에 맞춰 함께 매칭돼요. [인원이 적어도 진행]을 켜면 2명부터 희망 인원 사이로 모여요. 실제 사용자와는 매칭되지 않아요.',
  '제안을 거절하거나 매칭 확정 3분 뒤에 취소하면 실제 회원처럼 대기시간이 생겨요.',
  '화면 위 [상태 초기화하기]를 누르면 대기시간과 진행 중인 매칭이 처음으로 돌아가요.',
  '체험 계정으로는 댓글과 문의를 작성할 수 없어요.',
] as const;

type DemoGuideDialogProps = {
  open: boolean;
  onClose: () => void;
  /** 없으면 안내만 보여 준다(마이페이지 다시 보기). */
  onStart?: () => void;
  starting?: boolean;
  errorMessage?: string | null;
};

export default function DemoGuideDialog({ open, onClose, onStart, starting = false, errorMessage }: DemoGuideDialogProps) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !starting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, starting, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 sm:items-center sm:p-5">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="demo-guide-title"
        className="w-full max-w-[430px] rounded-t-3xl bg-white p-5 sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="demo-guide-title" className="text-[18px] font-bold text-ink">
            체험 계정으로 둘러보기
          </h2>
          <button type="button" aria-label="체험 안내 닫기" onClick={onClose} disabled={starting}>
            <X aria-hidden="true" />
          </button>
        </div>
        <ul className="mt-4 flex flex-col gap-2.5">
          {DEMO_GUIDE_ITEMS.map((item) => (
            <li key={item} className="flex gap-2 text-[14px] leading-relaxed text-ink/75">
              <span aria-hidden="true" className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-coral" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
        {errorMessage && (
          <p role="alert" className="mt-4 rounded-2xl bg-coral/10 px-4 py-3 text-sm text-coral">
            {errorMessage}
          </p>
        )}
        <button
          type="button"
          onClick={onStart ?? onClose}
          disabled={starting}
          className="mt-5 h-12 w-full rounded-2xl bg-coral text-[15px] font-bold text-white disabled:opacity-60"
        >
          {onStart ? (starting ? '체험 계정을 만드는 중...' : '체험 시작하기') : '확인'}
        </button>
      </section>
    </div>
  );
}
