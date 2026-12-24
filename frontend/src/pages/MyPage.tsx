import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, Heart, MapPinCheck, HeartHandshake, MessageCircleQuestion, Pencil, ShieldX, Sparkles } from 'lucide-react';
import { authApi } from '../api/auth';
import { matchHistoryApi } from '../api/matchHistory';
import { checkinApi } from '../api/checkin';
import { memberProfileApi, type MemberProfile } from '../api/memberProfile';
import AccountRestrictionNotice from '../components/common/AccountRestrictionNotice';
import WithdrawalConfirmDialog from '../components/member/WithdrawalConfirmDialog';
import { preferenceEmbeddingApi } from '../api/preferenceEmbedding';
import {
  isPreferenceStateKnown,
  preferenceActionLabel,
  preferenceStatusDescription,
  preferenceStatusLabel,
  preferenceStatusTone,
  resolvePreferenceState,
  type PreferenceState,
} from '../components/preference/preferenceStatus';
import { contentBookmarksApi, type BookmarkedContent } from '../api/contentBookmarks';
import { inquiriesApi } from '../api/inquiries';
import { bookmarkedContentId, bookmarkedContentTitle } from '../hooks/useContentBookmark';
import { clearSplashSeen } from '../components/splash/splashPolicy';
import MobileLayout from '../components/layout/MobileLayout';
import PageHeader from '../components/layout/PageHeader';
import Spinner from '../components/common/Spinner';
import MannerTemperatureBadge from '../components/member/MannerTemperatureBadge';
import DemoGuideDialog from '../components/demo/DemoGuideDialog';
import DemoResetDialog from '../components/demo/DemoResetDialog';

/** 마이페이지 요약에 보여줄 찜 항목 수. 전체는 /mypage/favorites에서 본다. */
const FAVORITE_PREVIEW_LIMIT = 6;

/** 요약 카드가 열어야 할 상세 경로. 축제/관광지 중 채워진 쪽을 따른다. */
export function bookmarkedContentPath(item: BookmarkedContent): string | null {
  const id = bookmarkedContentId(item);
  if (id === null) return null;
  return item.targetType === 'FESTIVAL' ? `/festivals/${id}` : `/spots/${id}`;
}

/**
 * 축제와 관광지 찜을 최신순으로 합쳐 상위 N건만 남긴다.
 * 두 종류를 각각 조회하므로 화면에서 한 번 더 정렬해야 순서가 섞이지 않는다.
 */
export function mergeFavoritePreview(
  festivals: readonly BookmarkedContent[],
  tourPlaces: readonly BookmarkedContent[],
  limit = FAVORITE_PREVIEW_LIMIT,
): BookmarkedContent[] {
  return [...festivals, ...tourPlaces]
    .filter((item) => bookmarkedContentPath(item) !== null)
    .sort((left, right) => right.bookmarkedAt.localeCompare(left.bookmarkedAt))
    .slice(0, limit);
}

export default function MyPage() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<MemberProfile | null>(null);
  const [demoGuideOpen, setDemoGuideOpen] = useState(false);
  const [demoResetOpen, setDemoResetOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [preferenceState, setPreferenceState] = useState<PreferenceState>('LOADING');
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isWithdrawalOpen, setIsWithdrawalOpen] = useState(false);
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [withdrawalError, setWithdrawalError] = useState<string | null>(null);
  const [matchHistory, setMatchHistory] = useState<{ count: number; hasMore: boolean } | null>(null);
  const [checkInHistory, setCheckInHistory] = useState<{ count: number; hasMore: boolean } | null>(null);
  const [favorites, setFavorites] = useState<BookmarkedContent[] | null>(null);
  const [unreadInquiryCount, setUnreadInquiryCount] = useState(0);

  // 미확인 답변 수도 부가 정보다. 실패하면 badge를 감추고 진입점은 그대로 둔다.
  useEffect(() => {
    const controller = new AbortController();
    inquiriesApi
      .getUnreadCount(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setUnreadInquiryCount(result.count);
      })
      .catch(() => {
        if (!controller.signal.aborted) setUnreadInquiryCount(0);
      });
    return () => controller.abort();
  }, []);

  // 찜 요약은 부가 정보다. 조회에 실패하면 빈 목록으로 두고 마이페이지는 그대로 보여준다.
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      contentBookmarksApi.getMine('FESTIVAL', 0, FAVORITE_PREVIEW_LIMIT, controller.signal),
      contentBookmarksApi.getMine('TOUR_PLACE', 0, FAVORITE_PREVIEW_LIMIT, controller.signal),
    ])
      .then(([festivalPage, tourPlacePage]) => {
        if (controller.signal.aborted) return;
        setFavorites(mergeFavoritePreview(festivalPage.items, tourPlacePage.items));
      })
      .catch(() => {
        if (!controller.signal.aborted) setFavorites([]);
      });
    return () => controller.abort();
  }, []);

  // 취향 상태는 부가 정보다. 조회에 실패하면 섹션을 조용히 숨기고 마이페이지는 그대로 보여준다.
  useEffect(() => {
    let cancelled = false;
    preferenceEmbeddingApi.get()
      .then((embedding) => {
        if (!cancelled) setPreferenceState(resolvePreferenceState(embedding));
      })
      .catch(() => {
        if (!cancelled) setPreferenceState('UNAVAILABLE');
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    memberProfileApi
      .getMine()
      .then((memberProfile) => {
        if (!cancelled) setProfile(memberProfile);
      })
      .catch(() => {
        if (!cancelled) setErrorMessage('프로필 정보를 불러오지 못했습니다.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 매칭 기록 건수는 부가 정보다. 조회에 실패해도 카드는 그대로 두고 진입만 유지한다.
  useEffect(() => {
    const controller = new AbortController();
    matchHistoryApi.getMine(null, controller.signal)
      .then((history) => {
        if (!controller.signal.aborted) {
          // 첫 page만 읽으므로 뒤가 더 있으면 정확한 총계가 아니라 "20+"로 표기한다.
          setMatchHistory({
            count: history.items.length,
            hasMore: history.pagination.hasNext,
          });
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  // 체크인 기록 건수도 부가 정보다. 매칭 기록과 같은 이유로 실패를 화면에 드러내지 않는다.
  useEffect(() => {
    const controller = new AbortController();
    checkinApi.getMyHistory(null, controller.signal)
      .then((history) => {
        if (!controller.signal.aborted) {
          setCheckInHistory({
            count: history.items.length,
            hasMore: history.pagination.hasNext,
          });
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  // 로그아웃은 서버가 refresh token을 폐기하고 cookie를 만료시켜야 완료된다.
  // 호출이 실패해도 공용 기기에 화면을 남기지 않도록 로그인으로 보내되 실패 사실은 알린다.
  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await authApi.logout();
    } catch {
      setErrorMessage('로그아웃 처리에 실패했습니다. 공용 기기라면 브라우저를 종료해 주세요.');
    } finally {
      setIsLoggingOut(false);
      // 세션이 끝났으므로 다음 앱 진입은 첫 진입으로 되돌린다. 실패해도 화면상으로는
      // 로그아웃이라 finally에서 지운다.
      clearSplashSeen();
      navigate('/login', { replace: true });
    }
  };

  /**
   * 탈퇴는 서버가 익명화와 세션 폐기를 끝내야 완료된다.
   * 실패하면 계정이 그대로 남으므로 dialog를 닫지 않고 사유를 알린다.
   */
  const handleWithdraw = async () => {
    if (isWithdrawing) return;
    setIsWithdrawing(true);
    setWithdrawalError(null);
    try {
      await memberProfileApi.withdraw();
      // 탈퇴도 세션 종료다. 공용 기기라면 다음 사람에게는 실제로 첫 진입이다.
      clearSplashSeen();
      navigate('/login', { replace: true });
    } catch {
      setWithdrawalError('탈퇴 처리에 실패했습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      setIsWithdrawing(false);
    }
  };

  return (
    <MobileLayout>
      <PageHeader title="마이페이지" noBack />
      <main className="flex flex-col gap-5 px-5 pb-10 pt-1">
        {/* 제재 중이면 사유와 기간을 먼저 보여준다. 상태 이름만으로는 이유와 남은 기간을 알 수 없다. */}
        {profile?.sanction && (
          <AccountRestrictionNotice notice={profile.sanction} prominent />
        )}

        {/* 체험 계정(docs/33 5.3). 상단 띠와 같은 초기화를 여기서도 할 수 있다. */}
        {profile?.demo && (
          <section aria-label="체험 계정" className="flex flex-col gap-3 rounded-3xl bg-ink p-5 text-white">
            <div className="flex flex-col gap-1">
              <h2 className="text-[15px] font-bold">체험 계정으로 둘러보는 중이에요</h2>
              <p className="text-[13px] text-white/70">처음부터 다시 해 보고 싶으면 상태를 초기화하세요.</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDemoGuideOpen(true)}
                className="h-11 rounded-2xl bg-white/15 text-[13px] font-semibold text-white"
              >
                체험 계정 안내 다시 보기
              </button>
              <button
                type="button"
                onClick={() => setDemoResetOpen(true)}
                className="h-11 rounded-2xl bg-coral text-[13px] font-bold text-white"
              >
                상태 초기화하기
              </button>
            </div>
          </section>
        )}


        {/* 프로필 카드 */}
        <section className="relative flex items-center gap-4 rounded-3xl bg-white p-5 pr-12 shadow-[0_1px_8px_rgba(34,48,62,0.05)]">
          <Link
            to="/profile/edit"
            aria-label="프로필 수정"
            className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-sand text-ink/55 active:bg-coral/10 active:text-coral"
          >
            <Pencil size={15} />
          </Link>
          {profile?.profileImageUrl ? (
            <img
              src={profile.profileImageUrl}
              alt={`${profile.nickname} 프로필`}
              className="h-14 w-14 shrink-0 rounded-full object-cover"
            />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-coral/10 text-lg font-bold text-coral">
              {profile?.nickname?.slice(0, 1) ?? '?'}
            </div>
          )}
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="text-[17px] font-bold text-ink">
              {profile?.nickname ?? <Spinner size="sm" />}
            </span>
            <span className="text-[13px] text-ink/50">
              {profile?.email ?? '등록된 이메일이 없습니다.'}
            </span>
            <span className="mt-1 text-[13px] leading-5 text-ink/65">
              {profile?.intro ?? '아직 작성한 한 줄 소개가 없습니다.'}
            </span>
          </div>
        </section>

        {/*
          매너온도(docs/19 4.9). 본인 것만 보여준다 — 다른 회원의 온도는 응답에도 없다.
          패널티 점수는 표시하지 않는다. 노쇼 쿨타임을 거는 내부 운영 값이다.
        */}
        <MannerTemperatureBadge temperature={profile?.mannerTemperature} />

        {/* 나의 여행 스타일 */}
        <section className="flex flex-col gap-2">
          <h2 className="text-[15px] font-bold text-ink">나의 여행 스타일</h2>
          <div className="flex flex-wrap gap-1.5">
            {profile?.travelStyles.map((style) => (
              <span key={style.code} className="rounded-full bg-white px-3 py-1.5 text-[13px] text-ink/70 shadow-sm">
                #{style.label}
              </span>
            ))}
            {profile && profile.travelStyles.length === 0 && (
              <span className="text-[13px] text-ink/50">설정된 여행 스타일이 없습니다.</span>
            )}
          </div>
        </section>

        {/* 취향 전격 분석 상태 */}
        {isPreferenceStateKnown(preferenceState) && (
          <section className="flex flex-col gap-2">
            <h2 className="text-[15px] font-bold text-ink">취향 전격 분석</h2>
            <Link
              to="/profile/edit"
              className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3.5 shadow-[0_1px_8px_rgba(34,48,62,0.05)]"
            >
              <Sparkles size={18} className="shrink-0 text-coral" aria-hidden="true" />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span
                  className={`w-fit rounded-full px-2.5 py-1 text-[12px] font-semibold ${preferenceStatusTone(preferenceState)}`}
                >
                  {preferenceStatusLabel(preferenceState)}
                </span>
                <span className="text-[13px] leading-5 text-ink/55">
                  {preferenceStatusDescription(preferenceState)}
                </span>
              </span>
              <span className="shrink-0 text-[13px] font-semibold text-coral">
                {preferenceActionLabel(preferenceState)}
              </span>
              <ChevronRight size={16} className="shrink-0 text-ink/30" aria-hidden="true" />
            </Link>
          </section>
        )}

        {errorMessage && <p role="alert" className="text-sm text-coral">{errorMessage}</p>}

        {/* 기록 요약 */}
        <section className="grid grid-cols-2 gap-3">
          <Link
            to="/mypage/matches"
            className="flex flex-col gap-1 rounded-2xl bg-white p-4 shadow-[0_1px_8px_rgba(34,48,62,0.05)]"
          >
            <HeartHandshake size={18} className="text-coral" />
            <span className="text-lg font-bold text-ink tabular-nums">
              {matchHistory ? `${matchHistory.count}${matchHistory.hasMore ? '+' : ''}` : '-'}
            </span>
            <span className="text-xs text-ink/50">매칭 기록</span>
          </Link>
          <Link
            to="/mypage/check-ins"
            className="flex flex-col gap-1 rounded-2xl bg-white p-4 shadow-[0_1px_8px_rgba(34,48,62,0.05)]"
          >
            <MapPinCheck size={18} className="text-teal" />
            <span className="text-lg font-bold text-ink tabular-nums">
              {checkInHistory ? `${checkInHistory.count}${checkInHistory.hasMore ? '+' : ''}` : '-'}
            </span>
            <span className="text-xs text-ink/50">체크인 기록</span>
          </Link>
        </section>

        {/* 찜한 곳 — 축제와 관광지를 함께 최신순으로 보여주고 전체는 /mypage/favorites에서 본다 */}
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[15px] font-bold text-ink">찜한 곳</h2>
            <Link to="/mypage/favorites" className="flex items-center text-[13px] font-semibold text-ink/50">
              전체 보기
              <ChevronRight size={14} aria-hidden="true" />
            </Link>
          </div>
          <div className="flex flex-col gap-2">
            {favorites === null && (
              <div className="flex items-center gap-2 rounded-2xl bg-white px-4 py-3 shadow-[0_1px_8px_rgba(34,48,62,0.05)]">
                <Spinner size="sm" />
                <span className="text-[13px] text-ink/50">찜한 곳을 불러오는 중이에요</span>
              </div>
            )}
            {favorites?.length === 0 && (
              <p className="rounded-2xl bg-white px-4 py-3 text-[13px] text-ink/55 shadow-[0_1px_8px_rgba(34,48,62,0.05)]">
                아직 찜한 곳이 없어요
              </p>
            )}
            {favorites?.map((item) => (
              <Link
                key={`${item.targetType}-${bookmarkedContentId(item)}`}
                to={bookmarkedContentPath(item) ?? '/mypage/favorites'}
                className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-[0_1px_8px_rgba(34,48,62,0.05)]"
              >
                <Heart size={16} className="shrink-0 fill-coral text-coral" />
                <span className="flex-1 truncate text-[14px] font-medium text-ink">
                  {bookmarkedContentTitle(item)}
                </span>
                <ChevronRight size={16} className="text-ink/30" />
              </Link>
            ))}
          </div>
        </section>

        <Link to="/mypage/blocks" className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-sm">
          <ShieldX size={18} className="text-coral" aria-hidden="true" />
          <span className="flex-1 text-[14px] font-semibold text-ink">차단 회원 관리</span>
          <ChevronRight size={16} className="text-ink/30" aria-hidden="true" />
        </Link>

        {/* 관리자 답변을 밀어줄 채널이 없어 이 badge가 유일한 도달 신호다(docs/29 2.2). */}
        <Link to="/mypage/inquiries" className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-sm">
          <MessageCircleQuestion size={18} className="text-teal" aria-hidden="true" />
          <span className="flex-1 text-[14px] font-semibold text-ink">1:1 문의</span>
          {unreadInquiryCount > 0 && (
            <span
              className="rounded-full bg-coral px-1.5 py-0.5 text-[11px] font-bold text-white tabular-nums"
              aria-label={`확인하지 않은 답변 ${unreadInquiryCount}건`}
            >
              {unreadInquiryCount}
            </span>
          )}
          <ChevronRight size={16} className="text-ink/30" aria-hidden="true" />
        </Link>

        <button
          type="button"
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="mt-2 rounded-2xl border border-line bg-white py-3.5 text-[14px] font-semibold text-ink/60 active:bg-sand disabled:opacity-60"
        >
          {isLoggingOut ? '로그아웃 중...' : '로그아웃'}
        </button>

        {/* 탈퇴는 되돌릴 수 없어 로그아웃보다 약하게 두고, 실행은 확인 dialog를 거친다. */}
        <button
          type="button"
          onClick={() => { setWithdrawalError(null); setIsWithdrawalOpen(true); }}
          className="pb-2 text-[13px] font-semibold text-ink/40 underline"
        >
          회원 탈퇴
        </button>
      </main>

      <DemoGuideDialog open={demoGuideOpen} onClose={() => setDemoGuideOpen(false)} />
      <DemoResetDialog open={demoResetOpen} onClose={() => setDemoResetOpen(false)} />

      {isWithdrawalOpen && (
        <WithdrawalConfirmDialog
          sanction={profile?.sanction ?? null}
          submitting={isWithdrawing}
          errorMessage={withdrawalError}
          onClose={() => setIsWithdrawalOpen(false)}
          onConfirm={handleWithdraw}
        />
      )}
    </MobileLayout>
  );
}
