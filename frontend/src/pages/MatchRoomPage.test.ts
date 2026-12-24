import { isValidElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '../api/apiClient';
import { GeolocationError } from '../utils/geolocation';
import type { CurrentMatchGroup } from '../api/matching';
import type { MatchRoomState } from '../hooks/useMatchRoom';
import TopNotice from '../components/common/TopNotice';
import { toNotificationMessage } from '../notifications/notificationMessages';
import {
  ArrivalChangeSnackbar,
  formatRemainingTime,
  formatFestivalPeriod,
  getEstimatedArrivalAt,
  handleDialogKeyDown,
  MatchRoomContent,
  matchRoomRedirectPath,
  matchEventText,
  memberArrivalText,
  CANCELLATION_OPTIONS,
  BlockDialog,
  ReportDialog,
  REPORT_REASON_OPTIONS,
} from './MatchRoomPage';

const group = (status: CurrentMatchGroup['status'] = 'CONFIRMED'): CurrentMatchGroup => ({
  groupId: 30,
  festivalId: 2,
  status,
    confirmedMemberCount: 2,
    currentMemberCount: 2,
  confirmedAt: '2026-07-27T12:00:20+09:00',
  arrivalDeadlineAt: '2026-07-27T12:30:20+09:00',
  meetingEndsAt: '2026-07-27T13:00:20+09:00',
  currentMemberId: 1,
  festival: {
    festivalId: 2,
    title: '춘천 여름 축제',
    address: '강원특별자치도 춘천시 중앙로',
    eventStartDate: '2026-07-27',
    eventEndDate: '2026-07-29',
  },
  members: [
    { memberId: 1, nickname: '여행자A', profileImageUrl: null, status: 'JOINED', arrivalMinutes: null, arrivalTimeSelectedAt: null },
    {
      memberId: 2,
      nickname: '여행자B',
      profileImageUrl: 'https://example.com/profile.png',
      status: 'ARRIVED',
      arrivalMinutes: 10,
      arrivalTimeSelectedAt: '2026-07-27T12:05:00+09:00',
      arrivedAt: '2026-07-27T12:12:00+09:00',
    },
  ],
  meetingHeld: false,
});

function renderNode(node: ReactNode): ReactNode {
  if (Array.isArray(node)) return node.map(renderNode);
  if (!isValidElement(node)) return node;
  const element = node;
  if (typeof element.type === 'function') {
    if (element.type.name === 'KakaoMeetingPointMap') return element;
    const Component = element.type as (props: typeof element.props) => ReactNode;
    return renderNode(Component(element.props));
  }
  return {
    ...element,
    props: { ...element.props, children: renderNode(element.props.children) },
  };
}

function elements(node: ReactNode): Array<{ type: unknown; props: Record<string, unknown> }> {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!isValidElement(node)) return [];
  return [node as never, ...elements(node.props.children)];
}

function text(node: ReactNode): string {
  if (Array.isArray(node)) return node.map(text).join('');
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (!isValidElement(node)) return '';
  return text(node.props.children);
}

describe('MatchRoomContent', () => {
  it('본인에는 차단 action이 없고 여러 상대의 memberId를 정확히 선택한다', () => {
    const current = group();
    current.confirmedMemberCount = 3;
    current.currentMemberCount = 3;
    current.members.push({
      memberId: 3, nickname: '여행자C', profileImageUrl: null, status: 'JOINED',
      arrivalMinutes: null, arrivalTimeSelectedAt: null,
    });
    const onOpenBlock = vi.fn();
    const tree = renderNode(MatchRoomContent({
      state: { status: 'READY', group: current, events: [], error: null,
        eventsError: null, actionError: null, isSubmitting: false },
      onRetry: vi.fn(), onSelectArrivalTime: vi.fn(), onOpenBlock,
    }));
    const blockButtons = elements(tree).filter(
      (element) => element.type === 'button' && String(element.props['aria-label']).includes('차단하기'),
    );
    expect(blockButtons.map((button) => button.props['aria-label'])).toEqual([
      '여행자B님 차단하기', '여행자C님 차단하기',
    ]);
    expect(blockButtons.some((button) => button.props['aria-label'] === '여행자A님 차단하기'))
      .toBe(false);
    (blockButtons[1].props.onClick as () => void)();
    expect(onOpenBlock).toHaveBeenCalledWith({ memberId: 3, nickname: '여행자C' });
  });

  it('신고와 차단 action을 독립적으로 유지한다', () => {
    const onOpenReport = vi.fn();
    const onOpenBlock = vi.fn();
    const tree = renderNode(MatchRoomContent({
      state: { status: 'READY', group: group(), events: [], error: null,
        eventsError: null, actionError: null, isSubmitting: false },
      onRetry: vi.fn(), onSelectArrivalTime: vi.fn(), onOpenReport, onOpenBlock,
    }));
    const buttons = elements(tree).filter((element) => element.type === 'button');
    (buttons.find((button) => button.props['aria-label'] === '여행자B님 신고하기')
      ?.props.onClick as () => void)();
    expect(onOpenReport).toHaveBeenCalledOnce();
    expect(onOpenBlock).not.toHaveBeenCalled();
    (buttons.find((button) => button.props['aria-label'] === '여행자B님 차단하기')
      ?.props.onClick as () => void)();
    expect(onOpenBlock).toHaveBeenCalledOnce();
  });

  it('차단 최종 확인에 대상·비노출·해제 불가 안내와 접근성 연결을 표시한다', () => {
    const tree = renderNode(BlockDialog({
      state: {
        target: { memberId: 2, nickname: '여행자B' }, open: true,
        submitting: false, error: null, successMessage: null,
      },
      onClose: vi.fn(), onSubmit: vi.fn(),
    }));
    const content = text(tree);
    expect(content).toContain('여행자B님을 차단할까요?');
    expect(content).toContain('앞으로 서로 매칭되지 않습니다');
    expect(content).toContain('차단 사실이나 누가 차단했는지는 알려지지 않습니다');
    expect(content).toContain('차단을 해제할 수 없습니다');
    expect(content).toContain('현재 진행 중인 매칭방과 상대 카드는 그대로 유지됩니다');
    expect(content).not.toContain('blockId');
    expect(content).not.toContain('blocker');
    expect(elements(tree).find((element) => element.props.role === 'dialog')?.props)
      .toMatchObject({
        'aria-modal': 'true',
        'aria-labelledby': 'block-dialog-title',
        'aria-describedby': 'block-dialog-description',
      });
  });

  it('dialog Escape를 지원하고 제출 중에는 닫지 않으며 Tab focus를 순환한다', () => {
    const onClose = vi.fn();
    const preventDefault = vi.fn();
    const first = { focus: vi.fn() } as unknown as HTMLElement;
    const last = { focus: vi.fn() } as unknown as HTMLElement;

    handleDialogKeyDown(
      { key: 'Escape', shiftKey: false, preventDefault }, [first, last], first, false, onClose,
    );
    expect(onClose).toHaveBeenCalledOnce();
    handleDialogKeyDown(
      { key: 'Escape', shiftKey: false, preventDefault }, [first, last], first, true, onClose,
    );
    expect(onClose).toHaveBeenCalledOnce();

    handleDialogKeyDown(
      { key: 'Tab', shiftKey: false, preventDefault }, [first, last], last, false, onClose,
    );
    expect(preventDefault).toHaveBeenCalledOnce();
    expect(first.focus).toHaveBeenCalledOnce();
    handleDialogKeyDown(
      { key: 'Tab', shiftKey: true, preventDefault }, [first, last], first, false, onClose,
    );
    expect(last.focus).toHaveBeenCalledOnce();
  });

  it('취소는 제출하지 않고 제출 중 닫기·취소·확인을 막으며 실패 dialog를 유지한다', () => {
    const onClose = vi.fn();
    const onSubmit = vi.fn();
    const ready = renderNode(BlockDialog({
      state: { target: { memberId: 2, nickname: '여행자B' }, open: true,
        submitting: false, error: null, successMessage: null },
      onClose, onSubmit,
    }));
    const cancel = elements(ready).find((element) => text(element as never) === '취소');
    (cancel?.props.onClick as () => void)();
    expect(onClose).toHaveBeenCalledOnce();
    expect(onSubmit).not.toHaveBeenCalled();

    const failed = renderNode(BlockDialog({
      state: { target: { memberId: 2, nickname: '여행자B' }, open: true,
        submitting: true, error: new Error('network'), successMessage: null },
      onClose, onSubmit,
    }));
    expect(text(failed)).toContain('대상은 유지되며 다시 시도할 수 있어요');
    expect(elements(failed).filter((element) => element.type === 'button')
      .every((button) => button.props.disabled === true)).toBe(true);
    expect(elements(failed).some((element) => element.props.role === 'dialog')).toBe(true);
  });

  it('차단 성공 안내 뒤에도 상대 카드와 기존 snapshot을 유지한다', () => {
    const current = group();
    const onRetry = vi.fn();
    const onOpenReport = vi.fn();
    const tree = renderNode(MatchRoomContent({
      state: { status: 'READY', group: current, events: [], error: null,
        eventsError: null, actionError: null, isSubmitting: false },
      onRetry, onSelectArrivalTime: vi.fn(), onOpenReport,
      blockState: { target: null, open: false, submitting: false, error: null,
        successMessage: '회원을 차단했어요. 앞으로 서로 매칭되지 않아요.' },
      onClearBlockSuccess: vi.fn(),
    }));
    expect(text(tree)).toContain('회원을 차단했어요. 앞으로 서로 매칭되지 않아요.');
    expect(text(tree)).toContain('여행자B');
    expect(current.members).toHaveLength(2);
    expect(onRetry).not.toHaveBeenCalled();
    expect(onOpenReport).not.toHaveBeenCalled();
  });

  it('본인에는 신고 action이 없고 여러 상대에는 각 정확한 action이 있다', () => {
    const current = group();
    current.confirmedMemberCount = 3;
    current.currentMemberCount = 3;
    current.members.push({
      memberId: 3, nickname: '여행자C', profileImageUrl: null, status: 'JOINED',
      arrivalMinutes: null, arrivalTimeSelectedAt: null,
    });
    const onOpenReport = vi.fn();
    const tree = renderNode(MatchRoomContent({
      state: { status: 'READY', group: current, events: [], error: null,
        eventsError: null, actionError: null, isSubmitting: false },
      onRetry: vi.fn(), onSelectArrivalTime: vi.fn(), onOpenReport,
    }));
    const reportButtons = elements(tree).filter(
      (element) => element.type === 'button' && String(element.props['aria-label']).includes('신고하기'),
    );
    expect(reportButtons.map((button) => button.props['aria-label'])).toEqual([
      '여행자B님 신고하기', '여행자C님 신고하기',
    ]);
    expect(reportButtons.some((button) => button.props['aria-label'] === '여행자A님 신고하기')).toBe(false);
    (reportButtons[1].props.onClick as () => void)();
    expect(onOpenReport).toHaveBeenCalledWith({ memberId: 3, nickname: '여행자C' });
  });

  it('6개 한국어 사유와 명시적 최종 확인 및 SAFETY 안내를 표시한다', () => {
    const target = { memberId: 2, nickname: '여행자B' };
    const reasonTree = renderNode(ReportDialog({
      state: { target, reasonCode: 'SAFETY', step: 'REASON', submitting: false,
        error: null, successMessage: null },
      onSelectReason: vi.fn(), onConfirm: vi.fn(), onBack: vi.fn(), onClose: vi.fn(),
      onSubmit: vi.fn(),
    }));
    const content = text(reasonTree);
    REPORT_REASON_OPTIONS.forEach((option) => expect(content).toContain(option.label));
    expect(content).not.toContain('SEXUAL_HARASSMENT');
    expect(content).toContain('112 등 긴급 기관');
    expect(elements(reasonTree).some((element) => element.type === 'textarea')).toBe(false);

    const confirmTree = renderNode(ReportDialog({
      state: { target, reasonCode: 'SCAM', step: 'CONFIRM', submitting: false,
        error: null, successMessage: null },
      onSelectReason: vi.fn(), onConfirm: vi.fn(), onBack: vi.fn(), onClose: vi.fn(),
      onSubmit: vi.fn(),
    }));
    expect(text(confirmTree)).toContain('여행자B님');
    expect(text(confirmTree)).toContain('사기 의심');
    expect(text(confirmTree)).toContain('신고 즉시 제재가 확정되지는 않아요');
  });

  it('사유 미선택·제출 중 버튼을 비활성화하고 실패 시 dialog를 유지한다', () => {
    const target = { memberId: 2, nickname: '여행자B' };
    const unselected = renderNode(ReportDialog({
      state: { target, reasonCode: null, step: 'REASON', submitting: false,
        error: null, successMessage: null },
      onSelectReason: vi.fn(), onConfirm: vi.fn(), onBack: vi.fn(), onClose: vi.fn(),
      onSubmit: vi.fn(),
    }));
    const next = elements(unselected).find((element) => text(element as never) === '다음');
    expect(next?.props.disabled).toBe(true);

    const failed = renderNode(ReportDialog({
      state: { target, reasonCode: 'RUDE', step: 'CONFIRM', submitting: true,
        error: new Error('network'), successMessage: null },
      onSelectReason: vi.fn(), onConfirm: vi.fn(), onBack: vi.fn(), onClose: vi.fn(),
      onSubmit: vi.fn(),
    }));
    expect(text(failed)).toContain('신고를 접수하지 못했어요');
    const submit = elements(failed).find((element) => text(element as never) === '접수 중...');
    expect(submit?.props.disabled).toBe(true);
    expect(elements(failed).some((element) => element.props.role === 'dialog')).toBe(true);
  });
  it('만남 장소 카드와 지도 핀 영역을 도착 action보다 먼저 표시한다', () => {
    const current = group();
    current.meetingPoint = {
      name: '강릉단오문화관 정문',
      address: '강원특별자치도 강릉시 단오장길 1',
      contentId: 'kakao-place-id',
      longitude: 128.896123,
      latitude: 37.752456,
      candidateSearchRadiusMeters: 2000,
      arrivalRadiusMeters: 150,
    };
    const tree = renderNode(MatchRoomContent({
      state: { status: 'READY', group: current, events: [], error: null,
        eventsError: null, actionError: null, isSubmitting: false },
      onRetry: vi.fn(), onSelectArrivalTime: vi.fn(), onArrive: vi.fn(),
    }));
    const renderedText = text(tree);
    expect(renderedText).toContain('강릉단오문화관 정문');
    expect(renderedText).toContain('강원특별자치도 강릉시 단오장길 1');
    expect(renderedText).toContain('도착 인정 반경은 장소 핀 기준 150m');
    expect(renderedText).toContain('운영자가 확인한 공개 장소예요.');
    current.meetingPoint.contentId = 'AUTO-1117';
    const autoText = text(renderNode(MatchRoomContent({
      state: { status: 'READY', group: current, events: [], error: null,
        eventsError: null, actionError: null, isSubmitting: false },
      onRetry: vi.fn(), onSelectArrivalTime: vi.fn(), onArrive: vi.fn(),
    })));
    expect(autoText).toContain('축제장 대표 위치예요.');
    expect(autoText).not.toContain('운영자가 확인한');
    expect(renderedText.indexOf('만남 장소')).toBeLessThan(renderedText.indexOf('도착했어요'));
  });

  it('deadline 전 active 회원에게 세 구조화 취소 사유만 제공하고 자유 입력은 없다', () => {
    const tree = renderNode(MatchRoomContent({
      state: {
        status: 'READY', group: group(), events: [], error: null, eventsError: null,
        actionError: null, isSubmitting: false,
      },
      onRetry: vi.fn(),
      onSelectArrivalTime: vi.fn(),
      onCancel: vi.fn(),
      nowEpochMs: Date.parse('2026-07-27T12:10:00+09:00'),
    }));
    const content = text(tree);
    expect(content).toContain('못 갈 것 같아요');
    CANCELLATION_OPTIONS.forEach((option) => expect(content).toContain(option.label));
    expect(elements(tree).some((element) =>
      element.type === 'input' || element.type === 'textarea')).toBe(false);
  });

  // 상대가 먼저 나가면 현재 활성 참여자(group.members)에는 나 혼자만 남는다. meetingHeld를
  // 그 목록에서 다시 세면 항상 1명이라 "만남 성립 전"으로 잘못 보이고, 이미 만난 사람에게
  // 참여 취소(못 갈 것 같아요) 버튼만 뜬다. 서버가 내려주는 meetingHeld를 그대로 써야 한다.
  it('상대가 먼저 나가 혼자 남아도 도착한 사람에게는 먼저 갈게요만 보인다', () => {
    const current: CurrentMatchGroup = {
      ...group(),
      currentMemberId: 1,
      meetingHeld: true,
      members: [
        {
          memberId: 1,
          nickname: '여행자A',
          profileImageUrl: null,
          status: 'ARRIVED',
          arrivalMinutes: 0,
          arrivalTimeSelectedAt: '2026-07-27T12:00:00+09:00',
          arrivedAt: '2026-07-27T12:05:00+09:00',
        },
      ],
    };
    const tree = renderNode(MatchRoomContent({
      state: {
        status: 'READY', group: current, events: [], error: null, eventsError: null,
        actionError: null, isSubmitting: false,
      },
      onRetry: vi.fn(),
      onSelectArrivalTime: vi.fn(),
      onLeave: vi.fn(),
      nowEpochMs: Date.parse('2026-07-27T12:10:00+09:00'),
    }));
    const content = text(tree);
    expect(content).toContain('먼저 갈게요');
    expect(content).not.toContain('못 갈 것 같아요');
  });

  // 다른 사람들은 이미 만났고 나는 아직 오지 않았다. 먼저 갈게요는 도착한 사람 것이므로
  // 참여 취소가 보여야 하고, 서버도 이 경우 취소를 받는다(MatchCancellationService).
  it('다른 사람들이 이미 만났어도 도착 전이면 참여 취소와 안내가 보이고 먼저 갈게요는 없다', () => {
    const current: CurrentMatchGroup = {
      ...group(),
      currentMemberId: 1,
      meetingHeld: true,
      members: [
        {
          memberId: 1,
          nickname: '여행자A',
          profileImageUrl: null,
          status: 'JOINED',
          arrivalMinutes: null,
          arrivalTimeSelectedAt: null,
          arrivedAt: null,
        },
        {
          memberId: 2,
          nickname: '여행자B',
          profileImageUrl: null,
          status: 'ARRIVED',
          arrivalMinutes: 0,
          arrivalTimeSelectedAt: '2026-07-27T12:00:00+09:00',
          arrivedAt: '2026-07-27T12:05:00+09:00',
        },
        {
          memberId: 3,
          nickname: '여행자C',
          profileImageUrl: null,
          status: 'ARRIVED',
          arrivalMinutes: 0,
          arrivalTimeSelectedAt: '2026-07-27T12:00:00+09:00',
          arrivedAt: '2026-07-27T12:05:00+09:00',
        },
      ],
    };
    const tree = renderNode(MatchRoomContent({
      state: {
        status: 'READY', group: current, events: [], error: null, eventsError: null,
        actionError: null, isSubmitting: false,
      },
      onRetry: vi.fn(),
      onSelectArrivalTime: vi.fn(),
      onCancel: vi.fn(),
      nowEpochMs: Date.parse('2026-07-27T12:10:00+09:00'),
    }));
    const content = text(tree);
    expect(content).toContain('못 갈 것 같아요');
    expect(content).toContain('다른 참여자들은 이미 만났어요. 오기 어려우면 알려 주세요.');
    expect(content).not.toContain('먼저 갈게요');
  });

  it('meetingHeld가 false면 도착한 사람에게도 참여 취소만 보인다', () => {
    const current: CurrentMatchGroup = {
      ...group(),
      currentMemberId: 1,
      meetingHeld: false,
      members: [
        {
          memberId: 1,
          nickname: '여행자A',
          profileImageUrl: null,
          status: 'ARRIVED',
          arrivalMinutes: 0,
          arrivalTimeSelectedAt: '2026-07-27T12:00:00+09:00',
          arrivedAt: '2026-07-27T12:05:00+09:00',
        },
      ],
    };
    const tree = renderNode(MatchRoomContent({
      state: {
        status: 'READY', group: current, events: [], error: null, eventsError: null,
        actionError: null, isSubmitting: false,
      },
      onRetry: vi.fn(),
      onSelectArrivalTime: vi.fn(),
      onCancel: vi.fn(),
      nowEpochMs: Date.parse('2026-07-27T12:10:00+09:00'),
    }));
    const content = text(tree);
    expect(content).toContain('못 갈 것 같아요');
    expect(content).not.toContain('먼저 갈게요');
  });

  /**
   * 알림은 화면 <b>위</b> 한 자리에만 뜬다.
   *
   * <p>이 안내는 아래(`bottom-24`)에 있었다. 매칭 알림은 위에 뜨는데 같은 성격의 이 안내만
   * 아래에서 떠서, 사용자에게는 알림이 제각각 나타나는 것으로 보였다. 신고·차단 완료 안내도
   * 같은 자리에 있었고 그쪽은 자동 해제조차 없었다.
   */
  it('상대 도착 시간 변경 안내를 화면 위 접근 가능한 status로 표시한다', () => {
    const tree = renderNode(ArrivalChangeSnackbar({
      message: '테스트님이 도착 시간을 변경하였어요.',
    }));
    expect(text(tree)).toContain('테스트님이 도착 시간을 변경하였어요.');
    const snackbar = elements(tree).find((element) => element.props.role === 'status');
    expect(snackbar?.props['aria-live']).toBe('polite');
    expect(snackbar?.props.className).toContain('top-4');
    expect(snackbar?.props.className).not.toContain('bottom-');
    expect(renderNode(ArrivalChangeSnackbar({ message: null }))).toBeNull();
  });

  /** 신고·차단 완료 안내도 같은 자리, 같은 모양이다. */
  it('신고·차단 완료 안내를 화면 위에 닫기와 함께 표시한다', () => {
    const tree = renderNode(TopNotice({
      message: '민수님에 대한 신고가 접수됐어요.',
      onClose: vi.fn(),
    }));
    const notice = elements(tree).find((element) => element.props.role === 'status');
    expect(text(tree)).toContain('민수님에 대한 신고가 접수됐어요.');
    expect(notice?.props.className).toContain('top-4');
    expect(notice?.props.className).not.toContain('bottom-');
    expect(text(tree)).toContain('닫기');
  });

  it('current group null 상태만 /matching replace 이동 대상으로 판정한다', () => {
    expect(matchRoomRedirectPath('EMPTY')).toBe('/matching');
    expect(matchRoomRedirectPath('LOADING')).toBeNull();
    expect(matchRoomRedirectPath('READY')).toBeNull();
    expect(matchRoomRedirectPath('ERROR')).toBeNull();
  });

  it('loading 상태를 명확히 표시한다', () => {
    const tree = renderNode(MatchRoomContent({
      state: {
        status: 'LOADING', group: null, events: [], error: null, eventsError: null,
        actionError: null, isSubmitting: false,
      },
      onRetry: vi.fn(),
      onSelectArrivalTime: vi.fn(),
    }));
    expect(text(tree)).toContain('매칭방 정보를 불러오고 있어요');
    expect(elements(tree).some((element) => element.props.role === 'status')).toBe(true);
  });

  it.each([
    ['CONFIRMED', '만남 준비 중'],
    ['IN_PROGRESS', '미팅 진행 중'],
  ] as const)('%s group, 축제와 멤버 공개 정보를 렌더링한다', (status, statusText) => {
    const tree = renderNode(MatchRoomContent({
      state: {
        status: 'READY', group: group(status), events: [], error: null, eventsError: null,
        actionError: null, isSubmitting: false,
      },
      onRetry: vi.fn(),
      onSelectArrivalTime: vi.fn(),
    }));
    const content = text(tree);
    expect(content).toContain('매칭이 확정됐어요');
    expect(content).toContain(statusText);
    expect(content).toContain('2명');
    expect(content).toContain('춘천 여름 축제');
    expect(content).toContain('강원특별자치도 춘천시 중앙로');
    expect(content).toContain('2026-07-27 ~ 2026-07-29');
    expect(content).toContain('여행자A');
    expect(content).toContain('도착 시간 미정');
    expect(content).toContain('여행자B');
    expect(content).toContain('도착 완료');
    expect(content).not.toContain('메시지');
    expect(content).not.toContain('전송');
    expect(elements(tree).some((element) => element.type === 'input' || element.type === 'textarea')).toBe(false);
  });

  it('API 오류에서 안내와 재시도 UI를 제공한다', () => {
    const onRetry = vi.fn();
    const state: MatchRoomState = {
      status: 'ERROR',
      group: null,
      events: [],
      error: new Error('network'),
      eventsError: null,
      actionError: null,
      isSubmitting: false,
    };
    const tree = renderNode(MatchRoomContent({ state, onRetry, onSelectArrivalTime: vi.fn() }));
    expect(text(tree)).toContain('매칭방 정보를 불러오지 못했어요');
    const retry = elements(tree).find((element) => text(element as never) === '다시 시도');
    (retry?.props.onClick as () => void)();
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('MATCH_CONFIRMED와 도착 상태 기록을 결정적 순서와 KST 시각으로 렌더링한다', () => {
    const state: MatchRoomState = {
      status: 'READY',
      group: { ...group(), currentMemberId: 1 },
      events: [
        {
          eventId: 1,
          type: 'MATCH_CONFIRMED',
          occurredAt: '2026-07-30T00:00:00Z',
          actor: null,
          arrivalMinutes: null,
        },
        {
          eventId: 2,
          type: 'ARRIVAL_TIME_SELECTED',
          occurredAt: '2026-07-30T00:01:00Z',
          actor: { memberId: 1, nickname: '여행자A' },
          arrivalMinutes: 10,
        },
        {
          eventId: 3,
          type: 'MEMBER_ARRIVED',
          occurredAt: '2026-07-30T00:02:00Z',
          actor: { memberId: 2, nickname: '여행자B' },
          arrivalMinutes: null,
        },
      ],
      error: null,
      eventsError: null,
      actionError: null,
      isSubmitting: false,
    };

    const tree = renderNode(MatchRoomContent({
      state,
      onRetry: vi.fn(),
      onSelectArrivalTime: vi.fn(),
    }));
    const content = text(tree);
    expect(content.indexOf('매칭이 확정됐어요.'))
      .toBeLessThan(content.indexOf('내가 10분 후 도착할 예정이에요.'));
    expect(content).toContain('여행자B님이 만남 장소에 도착했어요.');
    expect(content).toContain('2026-07-30 09:01:00');
    expect(elements(tree).some((element) => element.type === 'time')).toBe(true);
  });

  /**
   * 같은 사건을 두 화면이 다른 말로 부르면 사용자는 다른 일이 일어난 것으로 읽는다.
   *
   * <p>종(알림함)에는 "상대가 만남 장소에 도착했어요"가, 상태방에는 "민수님이 도착했어요"가
   * 남아 있어서 "메인 화면 알림과 매칭방 알림이 다르다"는 제보가 나왔다. 닉네임만 다르고
   * 나머지 어휘는 같아야 한다.
   */
  it.each([
    ['MEMBER_ARRIVED', '만남 장소에 도착했어요'],
    ['MEMBER_CANCELLED', '참여를 취소했어요'],
    ['MEMBER_LEFT', '먼저 갔어요'],
    ['MEMBER_NO_SHOW', '도착 마감까지 오지 않았어요'],
  ] as const)('%s 문구는 알림 문구와 같은 어휘를 쓴다', (type, phrase) => {
    expect(matchEventText({
      eventId: 1,
      type,
      occurredAt: '2026-07-30T00:00:00Z',
      actor: { memberId: 2, nickname: '민수' },
      arrivalMinutes: null,
    }, 1)).toBe(`민수님이 ${phrase}.`);
    expect(toNotificationMessage({ reason: type }).title).toContain(phrase);
  });

  it.each([0, 5, 10, 20, 25, 30] as const)(
    '%s분 도착 예정 문구를 안전하게 표시한다',
    (minutes) => {
      expect(matchEventText({
        eventId: minutes + 1,
        type: 'ARRIVAL_TIME_SELECTED',
        occurredAt: '2026-07-30T00:00:00Z',
        actor: { memberId: 2, nickname: '민수' },
        arrivalMinutes: minutes,
      }, 1)).toBe(minutes === 0
        ? '민수님이 곧 도착할 예정이에요.'
        : `민수님이 ${minutes}분 후 도착할 예정이에요.`);
    },
  );

  it('빈 timeline과 events 단독 오류에서 기존 group을 유지하고 재시도한다', () => {
    const onRetry = vi.fn();
    const emptyTree = renderNode(MatchRoomContent({
      state: {
        status: 'READY', group: group(), events: [], error: null, eventsError: null,
        actionError: null, isSubmitting: false,
      },
      onRetry,
      onSelectArrivalTime: vi.fn(),
    }));
    expect(text(emptyTree)).toContain('아직 표시할 상태 기록이 없어요.');

    const errorTree = renderNode(MatchRoomContent({
      state: {
        status: 'READY', group: group(), events: [], error: null,
        eventsError: new Error('events network'), actionError: null, isSubmitting: false,
      },
      onRetry,
      onSelectArrivalTime: vi.fn(),
    }));
    expect(text(errorTree)).toContain('춘천 여름 축제');
    const retry = elements(errorTree).find(
      (element) => element.type === 'button' && text(element as never) === '다시 시도',
    );
    (retry?.props.onClick as () => void)();
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('접근 가능한 선택 panel에서 5/10/20/25분만 선택할 수 있다', () => {
    const onSelectArrivalTime = vi.fn().mockResolvedValue(true);
    const tree = renderNode(MatchRoomContent({
      state: {
        status: 'READY',
        group: group(),
        events: [],
        error: null,
        eventsError: null,
        actionError: null,
        isSubmitting: false,
      },
      onRetry: vi.fn(),
      onSelectArrivalTime,
    }));
    expect(elements(tree).some((element) => element.type === 'details')).toBe(true);
    expect(elements(tree).some((element) => element.type === 'summary')).toBe(true);
    for (const [label, minutes] of [
      ['5분', 5],
      ['10분', 10],
      ['20분', 20],
      ['25분', 25],
    ] as const) {
      const option = elements(tree).find(
        (element) => element.type === 'button' && text(element as never) === label,
      );
      (option?.props.onClick as () => void)();
      expect(onSelectArrivalTime).toHaveBeenCalledWith(minutes);
    }
    expect(text(tree)).not.toContain('지금 도착');
    expect(text(tree)).not.toContain('30분');
  });

  it('남은 전체 시간보다 긴 선택지만 비활성화한다', () => {
    const tree = renderNode(MatchRoomContent({
      state: {
        status: 'READY',
        group: group(),
        events: [],
        error: null,
        eventsError: null,
        actionError: null,
        isSubmitting: false,
      },
      onRetry: vi.fn(),
      onSelectArrivalTime: vi.fn(),
      nowEpochMs: Date.parse('2026-07-27T12:20:20+09:00'),
    }));
    const options = Object.fromEntries(
      elements(tree)
        .filter((element) => element.type === 'button')
        .map((element) => [text(element as never), element.props.disabled]),
    );
    expect(options['5분']).toBe(false);
    expect(options['10분']).toBe(false);
    expect(options['20분']).toBe(true);
    expect(options['25분']).toBe(true);
  });

  it('25분 선택은 예상 도착 시각이 마감과 같을 때까지 허용한다', () => {
    const boundary = renderNode(MatchRoomContent({
      state: {
        status: 'READY', group: group(), events: [], error: null, eventsError: null,
        actionError: null, isSubmitting: false,
      },
      onRetry: vi.fn(),
      onSelectArrivalTime: vi.fn(),
      nowEpochMs: Date.parse('2026-07-27T12:05:20+09:00'),
    }));
    const boundaryOption = elements(boundary).find(
      (element) => element.type === 'button' && text(element as never) === '25분',
    );
    expect(boundaryOption?.props.disabled).toBe(false);

    const exceeded = renderNode(MatchRoomContent({
      state: {
        status: 'READY', group: group(), events: [], error: null, eventsError: null,
        actionError: null, isSubmitting: false,
      },
      onRetry: vi.fn(),
      onSelectArrivalTime: vi.fn(),
      nowEpochMs: Date.parse('2026-07-27T12:05:20.001+09:00'),
    }));
    const exceededOption = elements(exceeded).find(
      (element) => element.type === 'button' && text(element as never) === '25분',
    );
    expect(exceededOption?.props.disabled).toBe(true);
  });

  it('최종 마감과 countdown 및 실제 예상 도착 시각을 표시한다', () => {
    const selected = group();
    selected.members[0] = {
      ...selected.members[0],
      status: 'ARRIVAL_TIME_SELECTED',
      arrivalMinutes: 10,
      arrivalTimeSelectedAt: '2026-07-27T12:05:20+09:00',
    };
    const tree = renderNode(MatchRoomContent({
      state: {
        status: 'READY',
        group: selected,
        events: [],
        error: null,
        eventsError: null,
        actionError: null,
        isSubmitting: false,
      },
      onRetry: vi.fn(),
      onSelectArrivalTime: vi.fn(),
      nowEpochMs: Date.parse('2026-07-27T12:10:20+09:00'),
    }));

    expect(text(tree)).toContain('최종 도착 마감');
    expect(text(tree)).toContain('2026-07-27 12:30:20');
    expect(text(tree)).toContain('전체 남은 시간20:00');
    expect(text(tree)).toContain('선택한 도착 시간10분');
    expect(text(tree)).toContain('예상 도착 시각2026-07-27 12:15:20');
    expect(text(tree)).toContain('예상 도착까지05:00');
  });

  it('개별 예정 시각이 지나도 전체 마감 전에는 안내하고 다시 선택할 수 있다', () => {
    const selected = group();
    selected.members[0] = {
      ...selected.members[0],
      status: 'ARRIVAL_TIME_SELECTED',
      arrivalMinutes: 5,
      arrivalTimeSelectedAt: '2026-07-27T12:05:20+09:00',
    };
    const tree = renderNode(MatchRoomContent({
      state: {
        status: 'READY',
        group: selected,
        events: [],
        error: null,
        eventsError: null,
        actionError: null,
        isSubmitting: false,
      },
      onRetry: vi.fn(),
      onSelectArrivalTime: vi.fn(),
      nowEpochMs: Date.parse('2026-07-27T12:11:20+09:00'),
    }));

    expect(text(tree)).toContain('예정 시간이 지났어요');
    expect(text(tree)).toContain('같은 시간을 다시 선택해도 예정 시각은 연장되지 않아요.');
    expect(text(tree)).toContain('몇 분 후 도착하나요?');
    const selectedOption = elements(tree).find(
      (element) => element.type === 'button' && text(element as never) === '5분 · 현재 선택',
    );
    expect(selectedOption?.props.disabled).toBe(true);
    expect(selectedOption?.props['aria-pressed']).toBe(true);
  });

  it('전체 마감부터 시간 선택과 도착 완료 action을 차단하고 노쇼 처리 대기를 안내한다', () => {
    const tree = renderNode(MatchRoomContent({
      state: {
        status: 'READY',
        group: group(),
        events: [],
        error: null,
        eventsError: null,
        actionError: null,
        isSubmitting: false,
      },
      onRetry: vi.fn(),
      onSelectArrivalTime: vi.fn(),
      onArrive: vi.fn(),
      nowEpochMs: Date.parse('2026-07-27T12:30:20+09:00'),
    }));

    expect(text(tree)).toContain('최종 도착 마감이 지나 예정 시간을 변경할 수 없어요.');
    expect(text(tree)).not.toContain('몇 분 후 도착하나요?');
    expect(text(tree)).not.toContain('축제 만남 장소에 도착했나요?');
    expect(text(tree)).not.toContain('도착했어요');
    expect(text(tree)).toContain('노쇼 처리 결과를 확인하고 있어요.');
    expect(elements(tree).some((element) => element.props.role === 'status')).toBe(true);
  });

  it('제출 중 선택을 막고 실패하면 기존 snapshot과 오류 안내를 유지한다', () => {
    const snapshot = group();
    const tree = renderNode(MatchRoomContent({
      state: {
        status: 'READY',
        group: snapshot,
        events: [],
        error: null,
        eventsError: null,
        actionError: new Error('network'),
        actionErrorSource: 'ARRIVAL_TIME',
        isSubmitting: true,
      },
      onRetry: vi.fn(),
      onSelectArrivalTime: vi.fn(),
    }));
    expect(text(tree)).toContain('저장 중...');
    expect(text(tree)).toContain('도착 예정 시간을 저장하지 못했어요');
    expect(text(tree)).toContain('여행자A');
    const optionButtons = elements(tree).filter(
      (element) => element.type === 'button' && ['5분', '10분', '20분', '25분'].includes(text(element as never)),
    );
    expect(optionButtons.every((button) => button.props.disabled === true)).toBe(true);
  });

  it('참여 상태와 nullable 행사 기간을 안전하게 표시한다', () => {
    expect(memberArrivalText({
      memberId: 1, nickname: 'a', profileImageUrl: null, status: 'JOINED',
      arrivalMinutes: null, arrivalTimeSelectedAt: null,
    })).toBe('도착 시간 미정');
    expect(memberArrivalText({
      memberId: 1, nickname: 'a', profileImageUrl: null, status: 'ARRIVAL_TIME_SELECTED',
      arrivalMinutes: 0, arrivalTimeSelectedAt: '2026-07-27T12:00:00+09:00',
    })).toBe('선택한 도착 시간: 곧 도착');
    expect(memberArrivalText({
      memberId: 1, nickname: 'a', profileImageUrl: null, status: 'ARRIVAL_TIME_SELECTED',
      arrivalMinutes: 10, arrivalTimeSelectedAt: '2026-07-27T12:00:00+09:00',
    })).toBe('선택한 도착 시간: 10분');
    expect(memberArrivalText({
      memberId: 1, nickname: 'a', profileImageUrl: null, status: 'ARRIVED',
      arrivalMinutes: 10, arrivalTimeSelectedAt: '2026-07-27T12:00:00+09:00',
    })).toBe('도착 완료');
    expect(formatFestivalPeriod(null, null)).toBe('행사 기간 정보 없음');
    expect(formatFestivalPeriod('2026-07-27', null)).toBe('2026-07-27');
  });

  it('자유 텍스트 입력을 제공하지 않는다', () => {
    const tree = renderNode(MatchRoomContent({
      state: {
        status: 'READY',
        group: group(),
        events: [],
        error: null,
        eventsError: null,
        actionError: null,
        isSubmitting: false,
      },
      onRetry: vi.fn(),
      onSelectArrivalTime: vi.fn(),
    }));
    expect(elements(tree).some((element) => element.type === 'input' || element.type === 'textarea')).toBe(false);
  });

  // 도착 인증이 반경 밖으로 거절돼도 화면에는 아무 변화가 없었다. 안내 자리가 없었기
  // 때문이다(docs/32 3.1).
  it('도착 인증이 거절되면 거리가 담긴 서버 문구를 도착 확인 자리에 보여준다', () => {
    const tree = renderNode(MatchRoomContent({
      state: {
        status: 'READY',
        group: { ...group(), currentMemberId: 1 },
        events: [],
        error: null,
        eventsError: null,
        actionError: new ApiClientError(
          '만남 장소에서 약 1.2km 떨어져 있어요. 150m 안에서 도착을 인증할 수 있어요.',
          409,
          'MATCHING_ARRIVAL_OUT_OF_RANGE',
          undefined,
        ),
        actionErrorSource: 'ARRIVE',
        isSubmitting: false,
      },
      onRetry: vi.fn(),
      onSelectArrivalTime: vi.fn(),
      onArrive: vi.fn(),
    }));
    const content = text(tree);
    expect(content).toContain('만남 장소에서 약 1.2km 떨어져 있어요.');
    // 실패한 버튼이 아닌 자리에는 뜨지 않는다.
    expect(content).not.toContain('도착 예정 시간을 저장하지 못했어요');
  });

  it('위치 권한이 거부되면 브라우저 안내를 그대로 도착 자리에 보여준다', () => {
    const tree = renderNode(MatchRoomContent({
      state: {
        status: 'READY',
        group: { ...group(), currentMemberId: 1 },
        events: [],
        error: null,
        eventsError: null,
        actionError: new GeolocationError('위치 권한이 필요해요. 브라우저 설정에서 위치 권한을 허용해주세요.'),
        actionErrorSource: 'ARRIVE',
        isSubmitting: false,
      },
      onRetry: vi.fn(),
      onSelectArrivalTime: vi.fn(),
      onArrive: vi.fn(),
    }));
    expect(text(tree)).toContain('위치 권한이 필요해요.');
  });

  it('본인이 JOINED이면 도착 확인 UI를 제공하고 ARRIVED이면 숨긴다', () => {
    const onArrive = vi.fn().mockResolvedValue(true);
    const joinedTree = renderNode(MatchRoomContent({
      state: {
        status: 'READY',
        group: { ...group(), currentMemberId: 1 },
        events: [],
        error: null,
        eventsError: null,
        actionError: null,
        isSubmitting: false,
      },
      onRetry: vi.fn(),
      onSelectArrivalTime: vi.fn(),
      onArrive,
    }));
    expect(text(joinedTree)).toContain('축제 만남 장소에 도착했나요?');
    const confirm = elements(joinedTree).find(
      (element) => element.type === 'button' && text(element as never) === '도착했어요',
    );
    (confirm?.props.onClick as (event: { currentTarget: { closest: () => null } }) => void)({
      currentTarget: { closest: () => null },
    });
    expect(onArrive).toHaveBeenCalledOnce();

    const arrivedTree = renderNode(MatchRoomContent({
      state: {
        status: 'READY',
        group: { ...group(), currentMemberId: 2 },
        events: [],
        error: null,
        eventsError: null,
        actionError: null,
        isSubmitting: false,
      },
      onRetry: vi.fn(),
      onSelectArrivalTime: vi.fn(),
      onArrive,
    }));
    expect(text(arrivedTree)).not.toContain('축제 만남 장소에 도착했나요?');
    expect(text(arrivedTree)).not.toContain('내 도착 예정 시간');
    expect(text(arrivedTree)).not.toContain('몇 분 후 도착하나요?');
    expect(text(arrivedTree)).toContain('2026-07-27 12:12:00');
  });

  it('countdown과 예상 도착 시각 계산은 절대 시각을 기준으로 한다', () => {
    expect(formatRemainingTime(
      '2026-07-27T12:30:20+09:00',
      Date.parse('2026-07-27T12:25:15+09:00'),
    )).toBe('05:05');
    expect(getEstimatedArrivalAt({
      memberId: 1,
      nickname: 'a',
      profileImageUrl: null,
      status: 'ARRIVAL_TIME_SELECTED',
      arrivalMinutes: 10,
      arrivalTimeSelectedAt: '2026-07-27T12:05:20+09:00',
    })).toBe('2026-07-27T03:15:20.000Z');
  });
});
