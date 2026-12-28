import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import DemoGuideDialog, { DEMO_GUIDE_ITEMS } from './DemoGuideDialog';
import DemoResetDialog from './DemoResetDialog';
import DemoLoginNoticeDialog, { DEMO_LOGIN_NOTICE_LINES } from './DemoLoginNoticeDialog';

const noop = () => {};

describe('DemoGuideDialog', () => {
  it('닫혀 있으면 아무것도 그리지 않는다', () => {
    expect(renderToStaticMarkup(<DemoGuideDialog open={false} onClose={noop} />)).toBe('');
  });

  it('입장 안내 문구를 모두 보이고 버튼 이름은 상태 초기화하기로 안내한다', () => {
    const markup = renderToStaticMarkup(<DemoGuideDialog open onClose={noop} onStart={noop} />);
    expect(markup).toContain('체험 계정으로 둘러보기');
    DEMO_GUIDE_ITEMS.forEach((item) => expect(markup).toContain(item));
    expect(markup).toContain('[상태 초기화하기]');
    // 체험자도 제한을 받는다는 것과 초기화로 풀린다는 것을 입장 전에 알린다.
    expect(markup).toContain('매칭 확정 3분 뒤에 취소하면 실제 회원처럼 대기시간이 생겨요');
    expect(markup).toContain('대기시간과 진행 중인 매칭이 처음으로 돌아가요');
    // 매너온도는 신고 확정으로만 바뀐다. 취소로 바뀐다고 안내하지 않는다.
    expect(markup).not.toContain('매너온도');
    expect(markup).toContain('24시간');
    expect(markup).toContain('실제 사용자와는 매칭되지 않아요');
    expect(markup).toContain('체험 시작하기');
  });

  it('마이페이지 다시 보기에는 시작 버튼 대신 확인만 있다', () => {
    const markup = renderToStaticMarkup(<DemoGuideDialog open onClose={noop} />);
    expect(markup).not.toContain('체험 시작하기');
    expect(markup).toContain('확인');
  });

  it('입장 실패 사유를 보인다', () => {
    const markup = renderToStaticMarkup(
      <DemoGuideDialog open onClose={noop} onStart={noop} errorMessage="체험 계정이 모두 사용 중이에요." />,
    );
    expect(markup).toContain('role="alert"');
    expect(markup).toContain('체험 계정이 모두 사용 중이에요.');
  });
});

describe('DemoLoginNoticeDialog', () => {
  const notice = (provider: 'kakao' | 'naver' | null) => renderToStaticMarkup(
    <DemoLoginNoticeDialog provider={provider} onClose={noop} onStartDemo={noop} onContinue={noop} />,
  );

  it('소셜 버튼을 누르기 전에는 아무것도 그리지 않는다', () => {
    expect(notice(null)).toBe('');
  });

  it('로그인 없이 체험하라고 안내하고 체험하기와 기존 회원 로그인을 고르게 한다', () => {
    const markup = notice('kakao');
    expect(markup).toContain('로그인 없이 바로 체험해 보세요');
    DEMO_LOGIN_NOTICE_LINES.forEach((line) => expect(markup).toContain(line));
    // 제출한 기능설명서의 표현과 맞춘다.
    expect(markup).toContain('테스트 계정');
    expect(markup).toContain('체크인·매칭·도착 인증');
    expect(markup).toContain('체험하기');
    expect(markup).toContain('이미 가입한 회원이에요');
  });

  it('소셜 로그인이 없는 기능처럼 보이지 않게 쓴다', () => {
    const markup = notice('naver');
    expect(markup).toContain('사전 등록된 계정만');
    expect(markup).not.toContain('팀 테스트');
    expect(markup).not.toContain('로그인할 수 없');
  });
});

describe('DemoResetDialog', () => {
  it('닫혀 있으면 아무것도 그리지 않는다', () => {
    expect(renderToStaticMarkup(<DemoResetDialog open={false} onClose={noop} />)).toBe('');
  });

  it('무엇이 정리되고 프로필은 남는다는 것을 알리고 취소와 초기화를 고르게 한다', () => {
    const markup = renderToStaticMarkup(<DemoResetDialog open onClose={noop} />);
    expect(markup).toContain('진행 중인 매칭과 상태방, 체크인이 모두 정리되고');
    expect(markup).toContain('대기시간도 처음으로 돌아가요');
    expect(markup).toContain('프로필은 그대로 유지돼요');
    expect(markup).not.toContain('프로필 입력부터');
    expect(markup).toContain('취소');
    expect(markup).toContain('초기화하기');
  });
});
