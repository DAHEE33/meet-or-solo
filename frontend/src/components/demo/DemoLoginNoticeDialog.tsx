import { useEffect } from 'react';
import { X } from 'lucide-react';
import type { OAuthProvider } from '../../utils/oauth';

/**
 * 체험하기가 켜진 동안 카카오·네이버 버튼을 누르면 먼저 띄우는 안내(docs/33 5.1).
 *
 * 소셜 로그인은 사전 등록된 계정만 통과하므로 심사위원을 [체험하기]로 안내한다. 제출한 기능설명서의
 * 표현(테스트 계정, 체크인·매칭·도착 인증)과 제출 양식의 "로그인 불필요"에 맞춘 문구다.
 */
export const DEMO_LOGIN_NOTICE_LINES = [
  '심사 기간에는 [체험하기]로 별도 로그인 없이 바로 이용할 수 있어요.',
  '체험 계정은 테스트 계정으로 지정되어 있어서, 현장에 가지 않아도 체크인·매칭·도착 인증까지 혼자서 확인할 수 있어요.',
  '카카오·네이버 로그인은 현재 사전 등록된 계정만 이용할 수 있어요.',
] as const;

type DemoLoginNoticeDialogProps = {
  /** 누른 소셜 버튼. null이면 닫혀 있다. */
  provider: OAuthProvider | null;
  onClose: () => void;
  onStartDemo: () => void;
  /** [이미 가입한 회원이에요]. 누른 버튼의 로그인으로 바로 이어간다. */
  onContinue: (provider: OAuthProvider) => void;
};

export default function DemoLoginNoticeDialog({ provider, onClose, onStartDemo, onContinue }: DemoLoginNoticeDialogProps) {
  const open = provider !== null;

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!provider) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 sm:items-center sm:p-5">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="demo-login-notice-title"
        className="w-full max-w-[430px] rounded-t-3xl bg-white p-5 sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="demo-login-notice-title" className="text-[18px] font-bold text-ink">
            로그인 없이 바로 체험해 보세요
          </h2>
          <button type="button" aria-label="안내 닫기" onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </div>
        <div className="mt-3 flex flex-col gap-2 text-[14px] leading-relaxed text-ink/75">
          <p>{DEMO_LOGIN_NOTICE_LINES[0]}</p>
          <p>{DEMO_LOGIN_NOTICE_LINES[1]}</p>
          <p className="text-[13px] text-ink/50">{DEMO_LOGIN_NOTICE_LINES[2]}</p>
        </div>
        <button
          type="button"
          onClick={onStartDemo}
          className="mt-5 h-12 w-full rounded-2xl bg-coral text-[15px] font-bold text-white"
        >
          체험하기
        </button>
        <button
          type="button"
          onClick={() => onContinue(provider)}
          className="mt-2 h-10 w-full text-[13px] font-medium text-ink/50 underline-offset-2 hover:underline"
        >
          이미 가입한 회원이에요 →
        </button>
      </section>
    </div>
  );
}
