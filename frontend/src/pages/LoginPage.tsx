import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Wordmark from '../components/brand/Wordmark';
import MobileLayout from '../components/layout/MobileLayout';
import AccountRestrictionNotice from '../components/common/AccountRestrictionNotice';
import { sanctionNoticeApi } from '../api/sanctionNotice';
import type { SanctionNotice } from '../api/types';
import { getOAuthLoginPath, type OAuthProvider } from '../utils/oauth';
import { demoApi, demoLandingPath } from '../api/demo';
import DemoGuideDialog from '../components/demo/DemoGuideDialog';
import DemoLoginNoticeDialog from '../components/demo/DemoLoginNoticeDialog';
import { getOrCreateDemoDeviceId } from '../utils/demoDevice';

/** 제재로 접근이 막혔을 때 서버가 붙이는 값. 사유·기간은 URL이 아니라 notice cookie로 온다. */
const RESTRICTED_ERROR = 'account_restricted';

/** 소셜 버튼을 눌렀을 때 바로 로그인할지, 체험하기 안내를 먼저 띄울지 정한다. */
export function socialClickAction(demoEnabled: boolean): 'notice' | 'login' {
  return demoEnabled ? 'notice' : 'login';
}

type LoginActionsProps = {
  demoEnabled: boolean;
  loadingProvider: OAuthProvider | null;
  onSocial: (provider: OAuthProvider) => void;
  onDemo: () => void;
};

/**
 * 로그인 버튼 묶음. 체험하기가 켜진 심사 기간에는 [로그인 없이 체험하기]를 맨 위에 크게 두고
 * 소셜 로그인은 아래에 작게 남긴다(docs/33 5.1). 기능설명서가 소셜 로그인을 기능으로 소개하므로 숨기지 않는다.
 */
export function LoginActions({ demoEnabled, loadingProvider, onSocial, onDemo }: LoginActionsProps) {
  const busy = loadingProvider !== null;
  const kakaoLabel = loadingProvider === 'kakao' ? '카카오로 이동 중...' : '카카오로 시작하기';
  const naverLabel = loadingProvider === 'naver' ? '네이버로 이동 중...' : '네이버로 시작하기';

  if (!demoEnabled) {
    return (
      <>
        <button
          type="button"
          onClick={() => onSocial('kakao')}
          disabled={busy}
          aria-label="카카오로 로그인"
          className="h-14 w-full rounded-2xl bg-[#FEE500] px-5 text-[15px] font-bold text-black transition-transform active:scale-[0.99]"
        >
          {kakaoLabel}
        </button>
        <button
          type="button"
          onClick={() => onSocial('naver')}
          disabled={busy}
          aria-label="네이버로 로그인"
          className="h-14 w-full rounded-2xl bg-[#03C75A] px-5 text-[15px] font-bold text-white transition-transform active:scale-[0.99] disabled:opacity-70"
        >
          {naverLabel}
        </button>
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={onDemo}
        disabled={busy}
        className="h-14 w-full rounded-2xl bg-coral px-5 text-[16px] font-bold text-white transition-transform active:scale-[0.99] disabled:opacity-70"
      >
        로그인 없이 체험하기
      </button>
      <p className="text-center text-[13px] text-ink/55">심사 기간에는 별도 로그인 없이 바로 이용할 수 있어요</p>
      <div className="mt-4 flex items-center gap-3 text-xs text-ink/40" aria-hidden="true">
        <span className="h-px flex-1 bg-ink/10" />
        또는
        <span className="h-px flex-1 bg-ink/10" />
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => onSocial('kakao')}
          disabled={busy}
          aria-label="카카오로 로그인"
          className="h-11 flex-1 rounded-xl bg-[#FEE500] px-3 text-[13px] font-bold text-black transition-transform active:scale-[0.99]"
        >
          {kakaoLabel}
        </button>
        <button
          type="button"
          onClick={() => onSocial('naver')}
          disabled={busy}
          aria-label="네이버로 로그인"
          className="h-11 flex-1 rounded-xl bg-[#03C75A] px-3 text-[13px] font-bold text-white transition-transform active:scale-[0.99] disabled:opacity-70"
        >
          {naverLabel}
        </button>
      </div>
    </>
  );
}

export default function LoginPage() {
  const [searchParams] = useSearchParams();
  const oauthError = searchParams.get('oauthError');
  const restricted = oauthError === RESTRICTED_ERROR;
  const [loadingProvider, setLoadingProvider] = useState<OAuthProvider | null>(null);
  const [sanction, setSanction] = useState<SanctionNotice | null>(null);
  const [demoEnabled, setDemoEnabled] = useState(false);
  const [demoGuideOpen, setDemoGuideOpen] = useState(false);
  const [demoStarting, setDemoStarting] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);
  const [noticeProvider, setNoticeProvider] = useState<OAuthProvider | null>(null);

  useEffect(() => {
    const resetLoadingProvider = () => setLoadingProvider(null);

    window.addEventListener('pageshow', resetLoadingProvider);
    return () => window.removeEventListener('pageshow', resetLoadingProvider);
  }, []);

  // 제재 안내는 서버가 내려준 단기 cookie로만 조회된다. 조회에 실패하면 아래 포괄 안내가 남는다.
  useEffect(() => {
    if (!restricted) return;
    const controller = new AbortController();
    sanctionNoticeApi.getMine(controller.signal)
      .then((loaded) => {
        if (!controller.signal.aborted) setSanction(loaded);
      })
      .catch(() => { /* 안내를 못 읽어도 로그인 화면은 그대로 쓸 수 있어야 한다. */ });
    return () => controller.abort();
  }, [restricted]);

  // 체험하기는 심사 기간에만 켠다(docs/33 5.1). 꺼져 있거나 조회에 실패하면 버튼을 숨긴다.
  useEffect(() => {
    const controller = new AbortController();
    demoApi.availability(controller.signal)
      .then((loaded) => {
        if (!controller.signal.aborted) setDemoEnabled(loaded.enabled);
      })
      .catch(() => { /* 버튼만 숨기면 된다. */ });
    return () => controller.abort();
  }, []);

  const startDemo = async () => {
    setDemoStarting(true);
    setDemoError(null);
    try {
      const session = await demoApi.login(getOrCreateDemoDeviceId());
      // 전체 페이지를 다시 불러와 새 session으로 시작한다.
      window.location.assign(demoLandingPath(session.memberStatus));
    } catch (error) {
      setDemoError(error instanceof Error && error.message ? error.message : '체험 계정을 만들지 못했어요. 잠시 후 다시 시도해 주세요.');
      setDemoStarting(false);
    }
  };

  const handleLogin = (provider: OAuthProvider) => {
    if (loadingProvider) return;
    setLoadingProvider(provider);
    window.location.href = getOAuthLoginPath(provider);
  };

  // 체험하기가 켜진 동안 소셜 로그인은 사전 등록된 계정만 통과하므로 먼저 체험하기를 안내한다.
  const handleSocial = (provider: OAuthProvider) => {
    if (socialClickAction(demoEnabled) === 'notice') setNoticeProvider(provider);
    else handleLogin(provider);
  };

  return (
    <MobileLayout showTabBar={false}>
      <main className="flex min-h-screen flex-col justify-center px-6 pb-12 pt-10">
        <div className="flex flex-col gap-2">
          <Wordmark className="text-3xl font-extrabold" />
          <p className="text-[15px] text-ink/60">혼자 온 여행, 함께가 될 수도 있으니까</p>
        </div>

        <div className="mt-10 flex flex-col gap-3">
          {restricted
            ? (
              sanction
                ? <AccountRestrictionNotice notice={sanction} />
                : (
                  /*
                    안내 조회 전이거나 notice cookie가 만료된 경우의 포괄 문구.
                    제재와 탈퇴가 모두 이 화면으로 오므로 "제재"라고 단정하지 않는다.
                    탈퇴한 사용자에게 "계정이 제재되어"가 뜨는 것은 틀린 안내다.
                  */
                  <p role="alert" className="rounded-2xl bg-coral/10 px-4 py-3 text-sm text-coral">
                    이 계정으로는 지금 로그인할 수 없습니다. 자세한 사유는 고객센터로 문의해 주세요.
                  </p>
                )
            )
            : (
              <>
                {oauthError && (
                  <p role="alert" className="rounded-2xl bg-coral/10 px-4 py-3 text-sm text-coral">
                    소셜 로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.
                  </p>
                )}
                {/*
                  제재된 계정은 다시 로그인해도 같은 화면으로 돌아온다. 버튼을 남겨두면 사용자가
                  재시도만 반복하므로 제재 안내에서는 로그인 버튼을 감춘다.
                */}
                <LoginActions
                  demoEnabled={demoEnabled}
                  loadingProvider={loadingProvider}
                  onSocial={handleSocial}
                  onDemo={() => setDemoGuideOpen(true)}
                />
              </>
            )}
        </div>

        {!restricted && (
          <p className="mt-5 text-center text-xs leading-5 text-ink/45">
            로그인 후 프로필 설정 단계에서 혼자왔니의 이용약관과 개인정보 수집·이용에 동의하게 됩니다.
          </p>
        )}
      </main>
      <DemoLoginNoticeDialog
        provider={noticeProvider}
        onClose={() => setNoticeProvider(null)}
        onStartDemo={() => {
          setNoticeProvider(null);
          setDemoGuideOpen(true);
        }}
        onContinue={(provider) => {
          setNoticeProvider(null);
          handleLogin(provider);
        }}
      />
      <DemoGuideDialog
        open={demoGuideOpen}
        onClose={() => setDemoGuideOpen(false)}
        onStart={startDemo}
        starting={demoStarting}
        errorMessage={demoError}
      />
    </MobileLayout>
  );
}
