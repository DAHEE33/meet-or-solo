import { CheckCircle2, Clock3, Flag, Loader2, RefreshCw, ShieldOff, Users, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type {
  ArrivalMinutesSelection,
  CurrentMatchGroup,
  MatchCancellationReason,
  MatchReportReasonCode,
} from '../api/matching';
import PrimaryButton from '../components/common/PrimaryButton';
import TopNotice, { NOTICE_DISMISS_MS } from '../components/common/TopNotice';
import MobileLayout from '../components/layout/MobileLayout';
import PageHeader from '../components/layout/PageHeader';
import KakaoMeetingPointMap from '../components/matching/KakaoMeetingPointMap';
import { useMatchRoom, type MatchRoomState } from '../hooks/useMatchRoom';
import { useMatchBlock, type MatchBlockState, type MatchBlockTarget } from '../hooks/useMatchBlock';
import { useMatchReport, type MatchReportState, type MatchReportTarget } from '../hooks/useMatchReport';
import { formatSeoulDateTime } from '../utils/dateTime';
import { describeMatchRoomError } from '../utils/matchRoomError';
import { profileImageSrc } from '../utils/profileImage';

export default function MatchRoomPage() {
  const navigate = useNavigate();
  const { state, refresh, selectArrivalTime, arrive, cancelParticipation, leave } = useMatchRoom();
  const report = useMatchReport();
  const block = useMatchBlock();
  const [nowEpochMs, setNowEpochMs] = useState(() => Date.now());

  useEffect(() => {
    const redirectPath = matchRoomRedirectPath(state.status);
    if (redirectPath) {
      navigate(redirectPath, {
        replace: true,
        state: state.terminationNotice
          ? { matchRoomNotice: state.terminationNotice }
          : undefined,
      });
    }
  }, [navigate, state.status, state.terminationNotice]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowEpochMs(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  useDialogFocusTrap(
    report.state.step !== 'CLOSED',
    report.state.submitting,
    '[data-report-dialog]',
    report.close,
  );
  useDialogFocusTrap(block.state.open, block.state.submitting, '[data-block-dialog]', block.close);

  // 신고·차단 완료 안내에는 자동 해제가 아예 없었다. 닫기를 누르기 전까지 화면에 남았고,
  // 그것도 "알림이 안 사라진다"의 한 갈래였다. 다른 알림과 같은 시간으로 맞춘다.
  useAutoDismiss(report.state.successMessage, report.clearSuccess);
  useAutoDismiss(block.state.successMessage, block.clearSuccess);

  return (
    <MobileLayout>
      <PageHeader title="매칭 상태방" />
      <main className="flex flex-col gap-5 px-5 pb-10 pt-1">
        <MatchRoomContent
          state={state}
          onRetry={() => void refresh()}
          onSelectArrivalTime={selectArrivalTime}
          onArrive={arrive}
          onCancel={cancelParticipation}
          onLeave={leave}
          reportState={report.state}
          onOpenReport={report.open}
          onSelectReportReason={report.selectReason}
          onConfirmReport={report.confirm}
          onBackReport={report.back}
          onCloseReport={report.close}
          onSubmitReport={(groupId) => report.submit(groupId)}
          onClearReportSuccess={report.clearSuccess}
          blockState={block.state}
          onOpenBlock={block.open}
          onCloseBlock={block.close}
          onSubmitBlock={(groupId) => block.submit(groupId)}
          onClearBlockSuccess={block.clearSuccess}
          nowEpochMs={nowEpochMs}
        />
      </main>
      <ArrivalChangeSnackbar message={state.arrivalChangeNotice} />
    </MobileLayout>
  );
}

/** 안내 문구가 생기면 {@link NOTICE_DISMISS_MS} 뒤에 스스로 내린다. */
function useAutoDismiss(message: string | null, clear: () => void) {
  useEffect(() => {
    if (!message) return undefined;
    const timer = window.setTimeout(clear, NOTICE_DISMISS_MS);
    return () => window.clearTimeout(timer);
  }, [clear, message]);
}

function useDialogFocusTrap(
  open: boolean,
  submitting: boolean,
  selector: string,
  onClose: () => void,
) {
  const submittingRef = useRef(submitting);
  submittingRef.current = submitting;
  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const dialog = document.querySelector<HTMLElement>(selector);
    dialog?.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      const focusable = Array.from(
        dialog?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [],
      );
      handleDialogKeyDown(
        event,
        focusable,
        document.activeElement instanceof HTMLElement ? document.activeElement : null,
        submittingRef.current,
        onClose,
      );
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      previousFocus?.focus();
    };
  }, [onClose, open, selector]);
}

export function handleDialogKeyDown(
  event: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'preventDefault'>,
  focusable: HTMLElement[],
  activeElement: HTMLElement | null,
  submitting: boolean,
  onClose: () => void,
) {
  if (event.key === 'Escape') {
    if (!submitting) onClose();
    return;
  }
  if (event.key !== 'Tab' || focusable.length === 0) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

export function matchRoomRedirectPath(status: MatchRoomState['status']): string | null {
  return status === 'EMPTY' ? '/matching' : null;
}

/** 축제 좌표로 자동 등록된 장소(`AUTO-`)는 운영자가 확인한 곳이 아니므로 문구를 나눈다. */
export function meetingPointNotice(contentId: string): string {
  return contentId.startsWith('AUTO-')
    ? '축제장 대표 위치예요. 도착 전에 지도를 확인해 주세요.'
    : '운영자가 확인한 공개 장소예요.';
}

export function MatchRoomContent({
  state,
  onRetry,
  onSelectArrivalTime,
  onArrive,
  onCancel,
  onLeave,
  reportState,
  onOpenReport,
  onSelectReportReason,
  onConfirmReport,
  onBackReport,
  onCloseReport,
  onSubmitReport,
  onClearReportSuccess,
  blockState,
  onOpenBlock,
  onCloseBlock,
  onSubmitBlock,
  onClearBlockSuccess,
  nowEpochMs,
}: {
  state: MatchRoomState;
  onRetry: () => void;
  onSelectArrivalTime: (minutes: ArrivalMinutes) => Promise<boolean>;
  onArrive?: () => Promise<boolean>;
  onCancel?: (reason: MatchCancellationReason) => Promise<boolean>;
  onLeave?: () => Promise<boolean>;
  reportState?: MatchReportState;
  onOpenReport?: (target: MatchReportTarget) => void;
  onSelectReportReason?: (reason: MatchReportReasonCode) => void;
  onConfirmReport?: () => void;
  onBackReport?: () => void;
  onCloseReport?: () => void;
  onSubmitReport?: (groupId: number) => Promise<boolean>;
  onClearReportSuccess?: () => void;
  blockState?: MatchBlockState;
  onOpenBlock?: (target: MatchBlockTarget) => void;
  onCloseBlock?: () => void;
  onSubmitBlock?: (groupId: number) => Promise<boolean>;
  onClearBlockSuccess?: () => void;
  nowEpochMs?: number;
}) {
  if (state.status === 'LOADING' || state.status === 'EMPTY') {
    return (
      <section role="status" className="flex flex-col items-center gap-3 rounded-3xl bg-white p-8 text-center">
        <Loader2 size={28} className="animate-spin text-coral" />
        <p className="text-[14px] text-ink/60">매칭방 정보를 불러오고 있어요</p>
      </section>
    );
  }
  if (state.status === 'ERROR' || !state.group) {
    return (
      <section role="alert" className="flex flex-col items-center gap-4 rounded-3xl bg-white p-8 text-center">
        <RefreshCw size={28} className="text-coral" />
        <div>
          <h2 className="text-[17px] font-bold text-ink">매칭방 정보를 불러오지 못했어요</h2>
          <p className="mt-1 text-[13px] text-ink/55">확정된 매칭은 유지돼요. 다시 시도해주세요.</p>
        </div>
        <PrimaryButton onClick={onRetry}>다시 시도</PrimaryButton>
      </section>
    );
  }
  return (
    <CurrentGroupRoom
      group={state.group}
      events={state.events}
      eventsError={state.eventsError}
      isSubmitting={state.isSubmitting}
      actionError={state.actionError}
      actionErrorSource={state.actionErrorSource}
      onRetry={onRetry}
      onSelectArrivalTime={onSelectArrivalTime}
      onArrive={onArrive ?? (() => Promise.resolve(false))}
      onCancel={onCancel ?? (() => Promise.resolve(false))}
      onLeave={onLeave ?? (() => Promise.resolve(false))}
      reportState={reportState}
      onOpenReport={onOpenReport}
      onSelectReportReason={onSelectReportReason}
      onConfirmReport={onConfirmReport}
      onBackReport={onBackReport}
      onCloseReport={onCloseReport}
      onSubmitReport={onSubmitReport}
      onClearReportSuccess={onClearReportSuccess}
      blockState={blockState}
      onOpenBlock={onOpenBlock}
      onCloseBlock={onCloseBlock}
      onSubmitBlock={onSubmitBlock}
      onClearBlockSuccess={onClearBlockSuccess}
      nowEpochMs={nowEpochMs}
    />
  );
}

/**
 * 도착 시간 변경 안내.
 *
 * <p>화면 <b>위</b>에 뜬다. 예전에는 아래(`bottom-24`)에 있어서, 같은 성격의 매칭 알림이
 * 위에 뜨는 것과 자리가 갈렸다. 위치와 모양은 {@link TopNotice}가 갖는다.
 */
export function ArrivalChangeSnackbar({ message }: { message?: string | null }) {
  return <TopNotice message={message} />;
}

export type ArrivalMinutes = ArrivalMinutesSelection;

export function CurrentGroupRoom({
  group,
  events,
  eventsError,
  isSubmitting,
  actionError,
  actionErrorSource,
  onRetry,
  onSelectArrivalTime,
  onArrive,
  onCancel,
  onLeave,
  reportState,
  onOpenReport,
  onSelectReportReason,
  onConfirmReport,
  onBackReport,
  onCloseReport,
  onSubmitReport,
  onClearReportSuccess,
  blockState,
  onOpenBlock,
  onCloseBlock,
  onSubmitBlock,
  onClearBlockSuccess,
  nowEpochMs,
}: {
  group: CurrentMatchGroup;
  events: MatchRoomState['events'];
  eventsError: Error | null;
  isSubmitting: boolean;
  actionError: Error | null;
  actionErrorSource: MatchRoomState['actionErrorSource'];
  onRetry: () => void;
  onSelectArrivalTime: (minutes: ArrivalMinutes) => Promise<boolean>;
  onArrive: () => Promise<boolean>;
  onCancel: (reason: MatchCancellationReason) => Promise<boolean>;
  onLeave: () => Promise<boolean>;
  reportState?: MatchReportState;
  onOpenReport?: (target: MatchReportTarget) => void;
  onSelectReportReason?: (reason: MatchReportReasonCode) => void;
  onConfirmReport?: () => void;
  onBackReport?: () => void;
  onCloseReport?: () => void;
  onSubmitReport?: (groupId: number) => Promise<boolean>;
  onClearReportSuccess?: () => void;
  blockState?: MatchBlockState;
  onOpenBlock?: (target: MatchBlockTarget) => void;
  onCloseBlock?: () => void;
  onSubmitBlock?: (groupId: number) => Promise<boolean>;
  onClearBlockSuccess?: () => void;
  nowEpochMs?: number;
}) {
  const effectiveNowEpochMs = nowEpochMs ?? Date.parse(group.confirmedAt);
  // 전원이 도착해도 방은 닫히지 않는다. 만남이 끝나는 시각까지 상태방이 유지되고, 그때
  // 서버가 완료로 닫으면서 매너온도 보상을 준다(docs/19 4.11.2).
  const allArrived = group.members.length > 0
    && group.members.every((member) => member.status === 'ARRIVED');
  const statusText = allArrived
    ? '전원 도착 · 만남 진행 중'
    : group.status === 'IN_PROGRESS' ? '미팅 진행 중' : '만남 준비 중';
  const period = formatFestivalPeriod(group.festival.eventStartDate, group.festival.eventEndDate);
  const currentMember = group.members.find((member) => member.memberId === group.currentMemberId);
  const canArrive = currentMember?.status === 'JOINED'
    || currentMember?.status === 'ARRIVAL_TIME_SELECTED';
  const arrivalDeadlineReached = effectiveNowEpochMs >= Date.parse(group.arrivalDeadlineAt);
  const canSelectArrivalTime = canArrive && !arrivalDeadlineReached;
  const hasArrived = currentMember?.status === 'ARRIVED';
  // 도착자가 2명 이상이면 이미 만남이 성립했다. `group.members`는 현재 활성 참여자만 담고
  // 있어서, 상대가 먼저 나가 혼자 남으면 여기서 다시 세는 순간 항상 1명이 된다. 그래서
  // 서버가 이탈자까지 포함해 판정한 값을 그대로 쓴다(docs/32류 후속 수정).
  const meetingHeld = group.meetingHeld;
  // 나가는 경로가 만남 성립 여부로 갈린다(docs/19 4.11.3).
  //  - 성립 전: "못 갈 것 같아요"(참여 취소). 도착했더라도 마찬가지다. 도착 버튼을 눌렀다
  //    나가는 것만으로 취소 페널티를 피할 수 있으면, 오고 있는 사람에 대한 책임이 사라진다.
  //  - 성립 후: "먼저 갈게요". 이미 만났으므로 벌할 이유가 없고 매너온도도 그대로다.
  const canCancelParticipation = !arrivalDeadlineReached && (canArrive || (hasArrived && !meetingHeld));
  const canLeaveEarly = hasArrived && meetingHeld;
  const estimatedArrivalAt = getEstimatedArrivalAt(currentMember);
  const estimatedArrivalEpochMs = estimatedArrivalAt ? Date.parse(estimatedArrivalAt) : null;
  const estimatedArrivalPassed = estimatedArrivalEpochMs !== null
    && effectiveNowEpochMs > estimatedArrivalEpochMs;
  return (
    <>
      <section className="flex flex-col gap-3 rounded-3xl bg-white p-5 shadow-[0_1px_8px_rgba(34,48,62,0.05)]">
        <div className="flex items-center gap-2">
          <CheckCircle2 size={20} className="text-teal" />
          <h2 className="text-[17px] font-bold text-ink">매칭이 확정됐어요</h2>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px]">
          <dt className="text-ink/50">확정 시각</dt><dd className="text-right font-semibold text-ink">{formatSeoulDateTime(group.confirmedAt)}</dd>
          {allArrived ? (
            <>
              <dt className="text-ink/50">만남 종료 예정</dt><dd className="text-right font-semibold text-ink">{formatSeoulDateTime(group.meetingEndsAt)}</dd>
              <dt className="text-ink/50">남은 시간</dt><dd className="text-right font-semibold text-coral">{formatRemainingTime(group.meetingEndsAt, effectiveNowEpochMs)}</dd>
            </>
          ) : (
            <>
              <dt className="text-ink/50">최종 도착 마감</dt><dd className="text-right font-semibold text-ink">{formatSeoulDateTime(group.arrivalDeadlineAt)}</dd>
              <dt className="text-ink/50">전체 남은 시간</dt><dd className="text-right font-semibold text-coral">{formatRemainingTime(group.arrivalDeadlineAt, effectiveNowEpochMs)}</dd>
            </>
          )}
          <dt className="text-ink/50">확정 인원</dt><dd className="text-right font-semibold text-ink">{group.confirmedMemberCount}명</dd>
          <dt className="text-ink/50">현재 참여 인원</dt><dd className="text-right font-semibold text-ink">{group.currentMemberCount}명</dd>
          <dt className="text-ink/50">현재 상태</dt><dd className="text-right font-semibold text-teal">{statusText}</dd>
        </dl>
      </section>

      {group.meetingPoint && (
        <section aria-labelledby="meeting-point-title" className="flex flex-col gap-3 rounded-3xl bg-white p-5 shadow-[0_1px_8px_rgba(34,48,62,0.05)]">
          <div>
            <h2 id="meeting-point-title" className="text-[16px] font-bold text-ink">만남 장소</h2>
            <p className="mt-1 text-[12px] text-teal">{meetingPointNotice(group.meetingPoint.contentId)}</p>
          </div>
          <div>
            <p className="text-[15px] font-semibold text-ink">{group.meetingPoint.name}</p>
            <p className="mt-1 text-[13px] text-ink/60">{group.meetingPoint.address}</p>
          </div>
          <KakaoMeetingPointMap meetingPoint={group.meetingPoint} />
          <p className="rounded-xl bg-sand/60 px-3 py-2 text-[12px] text-ink/60">
            도착 인정 반경은 장소 핀 기준 {group.meetingPoint.arrivalRadiusMeters}m예요.
          </p>
        </section>
      )}

      {canArrive && !arrivalDeadlineReached && (
        <section className="flex flex-col gap-3 rounded-3xl bg-white p-5 shadow-[0_1px_8px_rgba(34,48,62,0.05)]">
          <details>
            <summary className={`cursor-pointer list-none rounded-2xl bg-coral px-4 py-3 text-center text-[15px] font-bold text-white ${isSubmitting ? 'pointer-events-none opacity-50' : ''}`}>
              도착했어요
            </summary>
            <div role="dialog" aria-modal="true" aria-labelledby="arrival-confirm-title" className="rounded-2xl border border-line bg-sand/40 p-4">
              <h2 id="arrival-confirm-title" className="text-[16px] font-bold text-ink">
                축제 만남 장소에 도착했나요?
              </h2>
              {/*
                반경 밖 거절·위치 권한 거부가 여기 뜬다. 이 자리가 없어서 도착이 거절돼도
                화면에는 아무 변화가 없었다(docs/32 3.1).
              */}
              {actionError && actionErrorSource === 'ARRIVE' && (
                <p role="alert" className="mt-3 rounded-2xl bg-coral/10 px-3 py-2 text-[13px] text-coral">
                  {describeMatchRoomError(actionError, 'ARRIVE')}
                </p>
              )}
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button type="button" disabled={isSubmitting} onClick={(event) => {
                  const details = event.currentTarget.closest('details');
                  if (details) details.open = false;
                }} className="rounded-2xl border border-line px-3 py-3 font-semibold">
                  아직이에요
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={(event) => {
                    const details = event.currentTarget.closest('details');
                    void onArrive().then((success) => {
                    if (success && details) details.open = false;
                    });
                  }}
                  className="rounded-2xl bg-coral px-3 py-3 font-bold text-white disabled:opacity-50"
                >
                  {isSubmitting ? '처리 중...' : '도착했어요'}
                </button>
              </div>
            </div>
          </details>
        </section>
      )}

      {canLeaveEarly && (
        <section className="flex flex-col gap-3 rounded-3xl bg-white p-5 shadow-[0_1px_8px_rgba(34,48,62,0.05)]">
          <details>
            <summary className={`cursor-pointer list-none rounded-2xl border border-line px-4 py-3 text-center text-[15px] font-bold text-ink/70 ${isSubmitting ? 'pointer-events-none opacity-50' : ''}`}>
              먼저 갈게요
            </summary>
            <div role="dialog" aria-modal="true" aria-labelledby="leave-title" className="mt-3 rounded-2xl border border-line bg-sand/40 p-4">
              <h2 id="leave-title" className="text-[16px] font-bold text-ink">만남에서 나갈까요?</h2>
              {/*
                페널티가 없다는 것을 분명히 말한다. 이 버튼은 벌을 주는 자리가 아니라 빠져나올
                문이고, 자리가 불편할 때 쓰는 경로이기 때문이다(docs/19 4.11.3).
              */}
              <p className="mt-1 text-[13px] text-ink/55">
                이미 만남이 성사돼서 매너온도는 그대로 올라가요. 불이익은 없어요.
              </p>
              {actionError && actionErrorSource === 'LEAVE' && (
                <p role="alert" className="mt-3 rounded-2xl bg-coral/10 px-3 py-2 text-[13px] text-coral">
                  {describeMatchRoomError(actionError, 'LEAVE')}
                </p>
              )}
              <div className="mt-4 grid gap-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void onLeave()}
                  className="rounded-2xl border border-line bg-white px-3 py-3 text-[14px] font-semibold disabled:opacity-50"
                >
                  {isSubmitting ? '처리 중...' : '나갈게요'}
                </button>
              </div>
            </div>
          </details>
        </section>
      )}

      {canCancelParticipation && (
        <section className="flex flex-col gap-3 rounded-3xl bg-white p-5 shadow-[0_1px_8px_rgba(34,48,62,0.05)]">
          {/* 나는 아직인데 다른 사람들은 이미 만났다. 오지 않을 거면 빨리 알려야 기다리지 않는다. */}
          {!hasArrived && meetingHeld && (
            <p className="text-center text-[13px] text-ink/60">
              다른 참여자들은 이미 만났어요. 오기 어려우면 알려 주세요.
            </p>
          )}
          <details>
            <summary className={`cursor-pointer list-none rounded-2xl border border-coral px-4 py-3 text-center text-[15px] font-bold text-coral ${isSubmitting ? 'pointer-events-none opacity-50' : ''}`}>
              못 갈 것 같아요
            </summary>
            <div role="dialog" aria-modal="true" aria-labelledby="cancellation-title" className="mt-3 rounded-2xl border border-line bg-sand/40 p-4">
              <h2 id="cancellation-title" className="text-[16px] font-bold text-ink">
                정말 참여를 취소할까요?
              </h2>
              <p className="mt-1 text-[13px] text-ink/55">
                취소 사유는 다른 멤버에게 공개되지 않아요.
                {hasArrived ? ' 아직 만남이 성사되지 않아 참여 취소로 처리돼요.' : ''}
              </p>
              {actionError && actionErrorSource === 'CANCEL' && (
                <p role="alert" className="mt-3 rounded-2xl bg-coral/10 px-3 py-2 text-[13px] text-coral">
                  {describeMatchRoomError(actionError, 'CANCEL')}
                </p>
              )}
              <div className="mt-4 grid gap-2">
                {CANCELLATION_OPTIONS.map((option) => (
                  <button
                    key={option.reason}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void onCancel(option.reason)}
                    className="rounded-2xl border border-line bg-white px-3 py-3 text-left text-[14px] font-semibold disabled:opacity-50"
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </details>
        </section>
      )}

      {canArrive && arrivalDeadlineReached && (
        <section
          role="status"
          aria-live="polite"
          className="rounded-3xl bg-white p-5 shadow-[0_1px_8px_rgba(34,48,62,0.05)]"
        >
          <p className="text-[15px] font-bold text-ink">최종 도착 마감이 지났어요</p>
          <p className="mt-1 text-[13px] text-ink/60">
            노쇼 처리 결과를 확인하고 있어요. 잠시 후 화면이 자동으로 변경됩니다.
          </p>
        </section>
      )}

      {canArrive && (
        <section className="flex flex-col gap-3 rounded-3xl bg-white p-5 shadow-[0_1px_8px_rgba(34,48,62,0.05)]">
          <h2 className="text-[16px] font-bold text-ink">내 도착 예정 시간</h2>
          <p className="text-[13px] text-ink/55">내 예상 도착 시간만 선택하거나 변경할 수 있어요.</p>
          {estimatedArrivalAt && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-2xl bg-sand/50 p-3 text-[13px]">
              <dt className="text-ink/50">선택한 도착 시간</dt>
              <dd className="text-right font-semibold text-ink">{currentMember?.arrivalMinutes}분</dd>
              <dt className="text-ink/50">예상 도착 시각</dt>
              <dd className="text-right font-semibold text-ink">{formatSeoulDateTime(estimatedArrivalAt)}</dd>
              <dt className="text-ink/50">예상 도착까지</dt>
              <dd className="text-right font-semibold text-teal">
                {estimatedArrivalPassed
                  ? '예정 시간이 지났어요'
                  : formatRemainingTime(estimatedArrivalAt, effectiveNowEpochMs)}
              </dd>
            </dl>
          )}
          {estimatedArrivalPassed && canSelectArrivalTime && (
            <p role="status" className="rounded-xl bg-coral/10 px-3 py-2 text-[13px] text-coral">
              다른 시간을 선택하거나 도착 완료를 눌러주세요. 같은 시간을 다시 선택해도 예정 시각은 연장되지 않아요.
            </p>
          )}
          {actionError && actionErrorSource === 'ARRIVAL_TIME' && (
            <p role="alert" className="rounded-xl bg-coral/10 px-3 py-2 text-[13px] text-coral">
              {describeMatchRoomError(actionError, 'ARRIVAL_TIME')}
            </p>
          )}
          {canSelectArrivalTime ? (
            <details>
              <summary className={`cursor-pointer list-none rounded-2xl bg-coral px-4 py-3 text-center text-[15px] font-bold text-white ${isSubmitting ? 'pointer-events-none opacity-50' : ''}`}>
                {isSubmitting ? '저장 중...' : '몇 분 후 도착하나요?'}
              </summary>
              <ArrivalTimePanel
                deadlineAt={group.arrivalDeadlineAt}
                nowEpochMs={effectiveNowEpochMs}
                isSubmitting={isSubmitting}
                selectedMinutes={currentMember?.arrivalMinutes ?? null}
                onSelect={(minutes) => void onSelectArrivalTime(minutes)}
              />
            </details>
          ) : (
            <p role="status" className="rounded-2xl bg-ink/5 px-4 py-3 text-[13px] text-ink/60">
              최종 도착 마감이 지나 예정 시간을 변경할 수 없어요.
            </p>
          )}
        </section>
      )}

      <section className="flex flex-col gap-2 rounded-3xl bg-white p-5 shadow-[0_1px_8px_rgba(34,48,62,0.05)]">
        <h2 className="text-[16px] font-bold text-ink">축제 정보</h2>
        <p className="text-[15px] font-semibold text-ink">{group.festival.title}</p>
        <p className="text-[13px] text-ink/60">{group.festival.address ?? '주소 정보 없음'}</p>
        <p className="text-[13px] text-ink/60">{period}</p>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Users size={18} className="text-coral" />
          <h2 className="text-[16px] font-bold text-ink">확정 멤버</h2>
        </div>
        {group.members.map((member) => (
          <article key={member.memberId} className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-[0_1px_8px_rgba(34,48,62,0.05)]">
            {member.profileImageUrl ? (
              <img src={profileImageSrc(member.profileImageUrl)} alt={`${member.nickname} 프로필`} className="h-12 w-12 rounded-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <div aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full bg-coral/15 font-bold text-coral">
                {member.nickname.slice(0, 1)}
              </div>
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[14px] font-semibold text-ink">{member.nickname}</span>
              <span className="text-[12px] text-teal">{memberArrivalText(member)}</span>
              {member.arrivedAt && (
                <span className="text-[11px] text-ink/50">{formatSeoulDateTime(member.arrivedAt)}</span>
              )}
            </div>
            {member.memberId !== group.currentMemberId && (onOpenReport || onOpenBlock) && (
              <div className="flex shrink-0 flex-col items-end gap-1">
                {onOpenReport && (
                  <button
                    type="button"
                    onClick={() => onOpenReport({ memberId: member.memberId, nickname: member.nickname })}
                    className="rounded-xl px-2 py-2 text-[12px] font-semibold text-ink/55 hover:bg-coral/10 hover:text-coral focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral"
                    aria-label={`${member.nickname}님 신고하기`}
                  >
                    <Flag aria-hidden="true" size={14} className="mr-1 inline" />
                    신고하기
                  </button>
                )}
                {onOpenBlock && (
                  <button
                    type="button"
                    onClick={() => onOpenBlock({ memberId: member.memberId, nickname: member.nickname })}
                    className="rounded-xl border border-ink/20 px-2 py-2 text-[12px] font-bold text-ink/70 hover:border-coral hover:bg-coral/10 hover:text-coral focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral"
                    aria-label={`${member.nickname}님 차단하기`}
                  >
                    <ShieldOff aria-hidden="true" size={14} className="mr-1 inline" />
                    차단하기
                  </button>
                )}
              </div>
            )}
          </article>
        ))}
      </section>

      <section
        aria-labelledby="match-room-timeline-title"
        className="flex flex-col gap-3 rounded-3xl bg-white p-5 shadow-[0_1px_8px_rgba(34,48,62,0.05)]"
      >
        <div className="flex items-center gap-2">
          <Clock3 size={18} className="text-coral" />
          <h2 id="match-room-timeline-title" className="text-[16px] font-bold text-ink">
            함께 만나는 과정
          </h2>
        </div>
        {eventsError && (
          <div role="alert" className="rounded-2xl bg-coral/10 px-4 py-3 text-[13px] text-coral">
            <p>상태 기록을 불러오지 못했어요.</p>
            <button type="button" onClick={onRetry} className="mt-2 font-bold underline">
              다시 시도
            </button>
          </div>
        )}
        {!eventsError && events.length === 0 && (
          <p className="rounded-2xl bg-sand/50 px-4 py-4 text-[13px] text-ink/55">
            아직 표시할 상태 기록이 없어요.
          </p>
        )}
        <ol className="flex flex-col gap-3">
          {events.map((event) => (
            <li
              key={event.eventId}
              className="relative rounded-2xl border border-line bg-sand/40 px-4 py-3"
            >
              <p className="text-[14px] font-semibold text-ink">
                {matchEventText(event, group.currentMemberId)}
              </p>
              <time dateTime={event.occurredAt} className="mt-1 block text-[11px] text-ink/45">
                {formatSeoulDateTime(event.occurredAt)}
              </time>
            </li>
          ))}
        </ol>
      </section>

      {/* 신고·차단 완료 안내도 위에 뜬다. 자동 해제는 MatchRoomPage가 건다. */}
      <TopNotice message={reportState?.successMessage} onClose={onClearReportSuccess} />
      <TopNotice message={blockState?.successMessage} onClose={onClearBlockSuccess} />

      {reportState && reportState.step !== 'CLOSED' && reportState.target && (
        <ReportDialog
          state={reportState}
          onSelectReason={onSelectReportReason ?? (() => undefined)}
          onConfirm={onConfirmReport ?? (() => undefined)}
          onBack={onBackReport ?? (() => undefined)}
          onClose={onCloseReport ?? (() => undefined)}
          onSubmit={() => void onSubmitReport?.(group.groupId)}
        />
      )}

      {blockState?.open && blockState.target && (
        <BlockDialog
          state={blockState}
          onClose={onCloseBlock ?? (() => undefined)}
          onSubmit={() => void onSubmitBlock?.(group.groupId)}
        />
      )}

    </>
  );
}

export function BlockDialog({
  state,
  onClose,
  onSubmit,
}: {
  state: MatchBlockState;
  onClose: () => void;
  onSubmit: () => void;
}) {
  if (!state.open || !state.target) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 p-0 sm:items-center sm:p-5">
      <section
        data-block-dialog
        role="dialog"
        aria-modal="true"
        aria-labelledby="block-dialog-title"
        aria-describedby="block-dialog-description"
        className="max-h-[90vh] w-full max-w-[430px] overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="block-dialog-title" className="text-[18px] font-bold text-ink">
              {state.target.nickname}님을 차단할까요?
            </h2>
            <p id="block-dialog-description" className="mt-1 text-[13px] leading-5 text-ink/60">
              차단 전에 아래 내용을 확인해주세요.
            </p>
          </div>
          <button type="button" disabled={state.submitting} onClick={onClose} aria-label="차단 창 닫기" className="rounded-full p-2 text-ink/55 disabled:opacity-50">
            <X aria-hidden="true" size={20} />
          </button>
        </div>

        <ul className="mt-5 list-disc space-y-2 rounded-2xl bg-sand/50 py-4 pl-9 pr-4 text-[14px] leading-6 text-ink/75">
          <li>차단하면 앞으로 서로 매칭되지 않습니다.</li>
          <li>상대에게 차단 사실이나 누가 차단했는지는 알려지지 않습니다.</li>
          <li>현재는 이 화면에서 차단을 해제할 수 없습니다.</li>
        </ul>
        <p className="mt-3 text-[12px] leading-5 text-ink/55">
          현재 진행 중인 매칭방과 상대 카드는 그대로 유지됩니다.
        </p>
        {state.error && (
          <p role="alert" className="mt-3 rounded-2xl bg-coral/10 px-4 py-3 text-[13px] text-coral">
            회원을 차단하지 못했어요. 대상은 유지되며 다시 시도할 수 있어요.
          </p>
        )}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button type="button" disabled={state.submitting} onClick={onClose} className="rounded-2xl border border-line px-3 py-3 font-semibold disabled:opacity-50">
            취소
          </button>
          <button type="button" disabled={state.submitting} onClick={onSubmit} className="rounded-2xl bg-coral px-3 py-3 font-bold text-white disabled:opacity-50">
            {state.submitting ? '차단 중...' : '이 회원 차단하기'}
          </button>
        </div>
      </section>
    </div>
  );
}

export const REPORT_REASON_OPTIONS: Array<{
  reasonCode: MatchReportReasonCode;
  label: string;
}> = [
  { reasonCode: 'RUDE', label: '무례한 행동' },
  { reasonCode: 'SEXUAL_HARASSMENT', label: '성희롱' },
  { reasonCode: 'NO_SHOW', label: '나타나지 않음' },
  { reasonCode: 'SCAM', label: '사기 의심' },
  { reasonCode: 'SAFETY', label: '안전 문제' },
  { reasonCode: 'OTHER', label: '기타' },
];

export function ReportDialog({
  state,
  onSelectReason,
  onConfirm,
  onBack,
  onClose,
  onSubmit,
}: {
  state: MatchReportState;
  onSelectReason: (reason: MatchReportReasonCode) => void;
  onConfirm: () => void;
  onBack: () => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  if (!state.target || state.step === 'CLOSED') return null;
  const selectedReason = REPORT_REASON_OPTIONS.find(
    (option) => option.reasonCode === state.reasonCode,
  );
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 p-0 sm:items-center sm:p-5">
      <section
        data-report-dialog
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-dialog-title"
        className="max-h-[90vh] w-full max-w-[430px] overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="report-dialog-title" className="text-[18px] font-bold text-ink">
              {state.step === 'REASON' ? '신고 사유를 선택해주세요' : '신고 내용을 확인해주세요'}
            </h2>
            <p className="mt-1 text-[13px] text-ink/55">신고 대상: {state.target.nickname}님</p>
          </div>
          <button type="button" disabled={state.submitting} onClick={onClose} aria-label="신고 창 닫기" className="rounded-full p-2 text-ink/55 disabled:opacity-50">
            <X aria-hidden="true" size={20} />
          </button>
        </div>

        {state.step === 'REASON' ? (
          <>
            <fieldset className="mt-5 grid gap-2">
              <legend className="sr-only">신고 사유</legend>
              {REPORT_REASON_OPTIONS.map((option) => (
                <button
                  key={option.reasonCode}
                  type="button"
                  aria-pressed={state.reasonCode === option.reasonCode}
                  onClick={() => onSelectReason(option.reasonCode)}
                  className={`rounded-2xl border px-4 py-3 text-left text-[14px] font-semibold ${state.reasonCode === option.reasonCode ? 'border-coral bg-coral/10 text-coral' : 'border-line text-ink'}`}
                >
                  {option.label}
                </button>
              ))}
            </fieldset>
            {state.reasonCode === 'SAFETY' && (
              <p role="note" className="mt-3 rounded-2xl bg-coral/10 px-4 py-3 text-[13px] text-ink/70">
                긴급한 위험이 있다면 신고 접수만 기다리지 말고 112 등 긴급 기관에 연락해주세요.
              </p>
            )}
            <p className="mt-4 text-[12px] leading-5 text-ink/55">
              신고는 운영 검토 대상이며 접수만으로 제재가 확정되지는 않아요.
            </p>
            <button type="button" disabled={!state.reasonCode} onClick={onConfirm} className="mt-4 w-full rounded-2xl bg-coral px-4 py-3 text-[15px] font-bold text-white disabled:opacity-40">
              다음
            </button>
          </>
        ) : (
          <>
            <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 rounded-2xl bg-sand/50 p-4 text-[14px]">
              <dt className="text-ink/50">신고 대상</dt>
              <dd className="text-right font-semibold text-ink">{state.target.nickname}님</dd>
              <dt className="text-ink/50">신고 사유</dt>
              <dd className="text-right font-semibold text-ink">{selectedReason?.label}</dd>
            </dl>
            {state.reasonCode === 'SAFETY' && (
              <p role="note" className="mt-3 rounded-2xl bg-coral/10 px-4 py-3 text-[13px] text-ink/70">
                긴급한 위험이 있다면 112 등 긴급 기관에 연락해주세요.
              </p>
            )}
            <p className="mt-4 text-[12px] leading-5 text-ink/55">
              제출 후 운영자가 내용을 검토하며, 신고 즉시 제재가 확정되지는 않아요.
            </p>
            {state.error && (
              <p role="alert" className="mt-3 rounded-2xl bg-coral/10 px-4 py-3 text-[13px] text-coral">
                신고를 접수하지 못했어요. 잠시 후 다시 시도해주세요.
              </p>
            )}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" disabled={state.submitting} onClick={onBack} className="rounded-2xl border border-line px-3 py-3 font-semibold disabled:opacity-50">이전</button>
              <button type="button" disabled={state.submitting} onClick={onSubmit} className="rounded-2xl bg-coral px-3 py-3 font-bold text-white disabled:opacity-50">
                {state.submitting ? '접수 중...' : '신고 접수하기'}
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

/**
 * 상태 기록 한 줄의 문구.
 *
 * <p><b>알림 문구(`notificationMessages.ts`)와 같은 어휘를 쓴다.</b> 같은 사건을 두 화면이
 * 다른 말로 부르면 사용자는 다른 일이 일어난 것으로 읽는다 — 종에는 "상대가 만남 장소에
 * 도착했어요"가, 상태방에는 "민수님이 도착했어요"가 남아 있었다.
 *
 * <p>닉네임은 여기서만 쓴다. 알림은 행위자 닉네임을 모르기 때문에 "상대가"로만 말할 수 있고,
 * 상태방은 그룹 구성원을 알고 있어 더 구체적으로 적을 수 있다. 어휘를 맞추되 이 차이는 둔다.
 */
export function matchEventText(
  event: MatchRoomState['events'][number],
  currentMemberId?: number,
): string {
  if (event.type === 'MATCH_CONFIRMED') return '매칭이 확정됐어요.';
  const actor = event.actor
    ? (event.actor.memberId === currentMemberId ? '내가' : `${event.actor.nickname}님이`)
    : '참여자가';
  if (event.type === 'MEMBER_ARRIVED') return `${actor} 만남 장소에 도착했어요.`;
  if (event.type === 'MEMBER_CANCELLED') return `${actor} 참여를 취소했어요.`;
  if (event.type === 'MEMBER_LEFT') return `${actor} 먼저 갔어요.`;
  if (event.type === 'MEMBER_NO_SHOW') {
    return `${actor} 도착 마감까지 오지 않았어요.`;
  }
  if (event.type === 'MATCH_CANCELLED') {
    return '남은 인원으로 만남을 이어갈 수 없어 만남이 종료됐어요.';
  }
  if (event.arrivalMinutes === 0) return `${actor} 곧 도착할 예정이에요.`;
  return `${actor} ${event.arrivalMinutes}분 후 도착할 예정이에요.`;
}

export const CANCELLATION_OPTIONS: Array<{
  reason: MatchCancellationReason;
  label: string;
}> = [
  { reason: 'SCHEDULE_CHANGED', label: '갑자기 일정이 생겼어요' },
  { reason: 'TRANSPORTATION_ISSUE', label: '이동이 어려워졌어요' },
  { reason: 'OTHER', label: '다른 이유가 있어요' },
];

export function ArrivalTimePanel({
  deadlineAt,
  nowEpochMs,
  isSubmitting,
  selectedMinutes = null,
  onSelect,
}: {
  deadlineAt: string;
  nowEpochMs: number;
  isSubmitting: boolean;
  selectedMinutes?: CurrentMatchGroup['members'][number]['arrivalMinutes'];
  onSelect: (minutes: ArrivalMinutes) => void;
}) {
  const options: Array<{ minutes: ArrivalMinutes; label: string }> = [
    { minutes: 5, label: '5분' },
    { minutes: 10, label: '10분' },
    { minutes: 20, label: '20분' },
    { minutes: 25, label: '25분' },
  ];
  return (
    <div role="region" aria-labelledby="arrival-time-title" className="mt-3 rounded-2xl border border-line bg-sand/40 p-3">
      <section>
        <div className="mb-3">
          <h2 id="arrival-time-title" className="text-[17px] font-bold text-ink">몇 분 후 도착하나요?</h2>
        </div>
        <div className="grid grid-cols-1 gap-2">
          {options.map((option) => {
            const exceedsDeadline = nowEpochMs >= Date.parse(deadlineAt)
              || nowEpochMs + option.minutes * 60_000 > Date.parse(deadlineAt);
            const selected = selectedMinutes === option.minutes;
            return (
            <button
              key={option.minutes}
              type="button"
              disabled={isSubmitting || exceedsDeadline || selected}
              aria-pressed={selected}
              onClick={() => onSelect(option.minutes)}
              className={`rounded-2xl border px-4 py-3 text-left text-[14px] font-semibold disabled:opacity-50 ${
                selected ? 'border-coral bg-coral/10 text-coral' : 'border-line text-ink'
              }`}
            >
              {option.label}{selected ? ' · 현재 선택' : ''}
            </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export function getEstimatedArrivalAt(
  member: CurrentMatchGroup['members'][number] | undefined,
): string | null {
  if (!member?.arrivalTimeSelectedAt || member.arrivalMinutes === null) return null;
  const selectedAt = Date.parse(member.arrivalTimeSelectedAt);
  if (Number.isNaN(selectedAt)) return null;
  return new Date(selectedAt + member.arrivalMinutes * 60_000).toISOString();
}

export function formatRemainingTime(targetAt: string, nowEpochMs: number): string {
  const targetEpochMs = Date.parse(targetAt);
  if (Number.isNaN(targetEpochMs) || targetEpochMs <= nowEpochMs) return '00:00';
  const totalSeconds = Math.ceil((targetEpochMs - nowEpochMs) / 1_000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function memberArrivalText(member: CurrentMatchGroup['members'][number]): string {
  if (member.status === 'ARRIVED') return '도착 완료';
  if (member.status === 'ARRIVAL_TIME_SELECTED') {
    return member.arrivalMinutes === 0
      ? '선택한 도착 시간: 곧 도착'
      : `선택한 도착 시간: ${member.arrivalMinutes ?? '-'}분`;
  }
  return '도착 시간 미정';
}

export function formatFestivalPeriod(start: string | null, end: string | null): string {
  if (!start && !end) return '행사 기간 정보 없음';
  if (start && end) return `${start} ~ ${end}`;
  return start ?? end ?? '행사 기간 정보 없음';
}
