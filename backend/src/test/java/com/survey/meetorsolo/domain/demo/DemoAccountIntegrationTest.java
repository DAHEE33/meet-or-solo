package com.survey.meetorsolo.domain.demo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doReturn;

import com.survey.meetorsolo.domain.auth.dto.AuthTokenResponse;
import com.survey.meetorsolo.domain.auth.service.AuthService;
import com.survey.meetorsolo.domain.content.comment.service.ContentCommentService;
import com.survey.meetorsolo.domain.content.support.ContentTarget;
import com.survey.meetorsolo.domain.content.support.ContentTargetType;
import com.survey.meetorsolo.domain.demo.service.DemoAccountService;
import com.survey.meetorsolo.domain.demo.service.DemoExpiryCleanupService;
import com.survey.meetorsolo.domain.demo.service.DemoGroupSizePicker;
import com.survey.meetorsolo.domain.demo.service.DemoPartnerAutomationService;
import com.survey.meetorsolo.domain.demo.service.DemoVirtualParticipantBootstrap;
import com.survey.meetorsolo.domain.demo.service.DemoWriteGuard;
import com.survey.meetorsolo.domain.matching.dto.MatchPoolEntryRequest;
import com.survey.meetorsolo.domain.matching.dto.MatchProposalActionRequest;
import com.survey.meetorsolo.domain.matching.dto.MatchingRestrictionResponse;
import com.survey.meetorsolo.domain.matching.service.MatchPoolCancellationService;
import com.survey.meetorsolo.domain.matching.service.MatchPoolEntryService;
import com.survey.meetorsolo.domain.matching.service.MatchProposalActionService;
import com.survey.meetorsolo.domain.matching.service.MatchingOrchestrationResult;
import com.survey.meetorsolo.domain.matching.service.MatchingOrchestrationService;
import com.survey.meetorsolo.domain.matching.service.MatchingQueryService;
import com.survey.meetorsolo.domain.member.service.MemberAccessPolicy;
import com.survey.meetorsolo.domain.member.service.MemberProfileService;
import com.survey.meetorsolo.global.error.ErrorCode;
import com.survey.meetorsolo.global.exception.BusinessException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.context.jdbc.SqlConfig;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

/**
 * 심사용 체험 계정(docs/33 5.1~5.3, 5.6 테스트 우선 대상).
 *
 * <p>가장 중요한 두 가지는 <b>일반 회원과 절대 섞이지 않는다</b>와 <b>[상태 초기화하기]가 아무
 * 기록도 남기지 않고 다른 회원을 건드리지 않는다</b>이다. 체험하기는 누구나 누를 수 있는
 * 버튼이라 두 규칙이 깨지면 운영 사용자에게 바로 영향이 간다.
 *
 * <p>가상 참가자(순서 5)는 아직 없으므로 fixture 회원을 {@code VIRTUAL}로 표시해 대신한다.
 */
@SpringBootTest(properties = {
        "spring.jpa.hibernate.ddl-auto=validate",
        "app.matching.scheduler.enabled=false",
        "app.matching.no-show-scheduler.enabled=false",
        // 실제 관광공사 API로 동기화하면 fixture 축제가 종료(ENDED) 처리돼 체크인이 무효가 된다.
        "app.festival.sync.enabled=false",
        "app.tour-place.sync.enabled=false",
        "app.matching.scheduler.collect-window=10s",
        "app.matching.scheduler.matching-fixed-delay=2s",
        "app.demo.enabled=true",
        "app.demo.account-ttl=24h",
        "app.demo.create-limit-per-ip-per-hour=3",
        "app.demo.active-account-cap=4",
        "app.demo.cleanup-fixed-delay=3600000",
        "app.demo.partner-scheduler.enabled=false"
})
@Testcontainers
@Import(DemoAccountIntegrationTest.MutableClockConfiguration.class)
@Sql(scripts = {"/fixtures/matching-engine-cleanup.sql", "/fixtures/matching-engine-foundation.sql"},
        config = @SqlConfig(transactionMode = SqlConfig.TransactionMode.ISOLATED))
class DemoAccountIntegrationTest {

    private static final long FESTIVAL = 9_100_001L;
    /** 가상 참가자 역할. fixture 차단(9110001-9110006)에 걸리지 않는 회원을 고른다. */
    private static final long VIRTUAL_A = 9_110_002L;
    private static final long VIRTUAL_B = 9_110_003L;
    /** 일반 회원. */
    private static final long REGULAR_A = 9_110_010L;
    private static final long REGULAR_B = 9_110_011L;
    /** fixture가 쿨타임을 넣어 둔 회원. */
    private static final long COOLED = 9_110_007L;
    private static final String IP = "203.0.113.7";
    private static final OffsetDateTime BASE_TIME =
            OffsetDateTime.of(2026, 7, 17, 15, 0, 0, 0, ZoneOffset.ofHours(9));

    @Container @ServiceConnection static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>(
            DockerImageName.parse("pgvector/pgvector:pg16").asCompatibleSubstituteFor("postgres"));

    @Autowired DemoAccountService demoAccounts;
    @Autowired DemoExpiryCleanupService expiryCleanup;
    @Autowired DemoVirtualParticipantBootstrap partnerBootstrap;
    @Autowired DemoPartnerAutomationService partnerAutomation;
    /** 무작위 인원은 단위 테스트가 다룬다. 여기서는 기본으로 희망 인원을 꽉 채운다. */
    @MockitoSpyBean DemoGroupSizePicker groupSizes;
    @Autowired MatchProposalActionService proposalActions;
    @Autowired MatchPoolCancellationService poolCancellation;
    @Autowired DemoWriteGuard writeGuard;
    @Autowired AuthService authService;
    @Autowired MemberAccessPolicy accessPolicy;
    @Autowired MemberProfileService profiles;
    @Autowired MatchPoolEntryService entryService;
    @Autowired MatchingOrchestrationService orchestration;
    @Autowired MatchingQueryService matchingQuery;
    @Autowired ContentCommentService comments;
    @Autowired MutableClock clock;
    @Autowired JdbcTemplate jdbc;

    @BeforeEach
    void resetScenario() {
        clock.reset(BASE_TIME.toInstant());
        // fixture가 members를 비우므로 가상 참가자 9명을 다시 준비한다.
        partnerBootstrap.ensureParticipants();
        doAnswer(invocation -> invocation.getArgument(0)).when(groupSizes).pick(anyInt(), anyBoolean());
        jdbc.update("DELETE FROM match_attempt_members");
        jdbc.update("DELETE FROM match_proposals");
        jdbc.update("DELETE FROM match_attempts");
        jdbc.update("DELETE FROM match_pools");
        jdbc.update("DELETE FROM match_collection_windows");
        jdbc.update("DELETE FROM user_blocks");
        jdbc.update("DELETE FROM match_opponent_exclusions");
        jdbc.update("DELETE FROM match_cooldowns WHERE member_id <> ?", COOLED);
    }

    // ---- 입장 ----

    @Test
    void 체험하기는_프로필_입력이_필요한_테스트_계정을_만든다() {
        AuthTokenResponse tokens = demoAccounts.login(device(), IP);

        assertThat(tokens.memberStatus()).isEqualTo("PROFILE_REQUIRED");
        var row = jdbc.queryForMap("SELECT * FROM members WHERE id = ?", tokens.memberId());
        assertThat(row.get("provider")).isEqualTo("DEMO");
        assertThat(row.get("demo_kind")).isEqualTo("VISITOR");
        assertThat(row.get("test_account")).as("현장에 가지 않고 체크인·도착").isEqualTo(true);
        assertThat((String) row.get("nickname")).as("가입 화면 닉네임 규칙(한글·영문·숫자)")
                .matches("체험자\\d{4}");
        assertThat(profiles.getProfile(tokens.memberId()).demo().expiresAt())
                .isEqualTo(BASE_TIME.plusHours(24));
        assertThat(count("SELECT count(*) FROM demo_issuances WHERE member_id = ?", tokens.memberId()))
                .isOne();
        assertThat((String) jdbc.queryForObject(
                "SELECT ip_hash FROM demo_issuances WHERE member_id = ?", String.class, tokens.memberId()))
                .as("IP 원문은 저장하지 않는다").doesNotContain(IP).hasSize(64);
    }

    @Test
    void 같은_기기는_같은_체험_계정으로_다시_들어간다() {
        String device = device();
        long first = demoAccounts.login(device, IP).memberId();
        long second = demoAccounts.login(device, IP).memberId();

        assertThat(second).isEqualTo(first);
        assertThat(count("SELECT count(*) FROM demo_issuances")).as("재입장은 발급이 아니다").isOne();
    }

    @Test
    void 만료된_체험자는_요청과_token_갱신이_거절되고_다시_누르면_새_계정이_생긴다() {
        String device = device();
        AuthTokenResponse first = demoAccounts.login(device, IP);
        accessPolicy.requireAccessible(first.memberId());

        clock.advance(Duration.ofHours(24));

        assertDemoError(() -> accessPolicy.requireAccessible(first.memberId()), ErrorCode.DEMO_ACCOUNT_EXPIRED);
        assertDemoError(() -> accessPolicy.requireBrowsable(first.memberId()), ErrorCode.DEMO_ACCOUNT_EXPIRED);
        assertDemoError(() -> authService.refresh(first.refreshToken()), ErrorCode.DEMO_ACCOUNT_EXPIRED);

        long second = demoAccounts.login(device, IP).memberId();
        assertThat(second).isNotEqualTo(first.memberId());
    }

    @Test
    void 같은_IP는_한_시간에_한도까지만_발급된다() {
        for (int i = 0; i < 3; i++) {
            demoAccounts.login(device(), IP);
        }
        assertDemoError(() -> demoAccounts.login(device(), IP), ErrorCode.DEMO_LOGIN_RATE_LIMITED);

        // 동시 상한(4)이 아니라 IP 한도(3)에 걸렸다는 것을 보이려고 다른 IP는 통과시킨다.
        demoAccounts.login(device(), "198.51.100.1");
        // 한 시간이 지나면 같은 IP도 다시 발급된다. 동시 상한에 걸리지 않게 앞선 계정은 비운다.
        jdbc.update("UPDATE members SET demo_expires_at = ? WHERE demo_kind = 'VISITOR'", BASE_TIME);
        clock.advance(Duration.ofMinutes(61));
        demoAccounts.login(device(), IP);
    }

    @Test
    void 동시에_살아_있는_체험_계정_수에는_상한이_있다() {
        for (int i = 0; i < 4; i++) {
            demoAccounts.login(device(), "198.51.100." + i);
        }
        assertDemoError(() -> demoAccounts.login(device(), "198.51.100.9"), ErrorCode.DEMO_ACCOUNT_CAP_REACHED);

        clock.advance(Duration.ofHours(24));
        demoAccounts.login(device(), "198.51.100.9");
    }

    // ---- 매칭 격리와 면제 ----

    @Test
    void 일반_회원과_체험_계정은_같은_구간에_있어도_섞이지_않는다() {
        markVirtual(VIRTUAL_A, VIRTUAL_B);
        enter(REGULAR_A, 2);
        enter(VIRTUAL_A, 2);
        enter(REGULAR_B, 2);
        enter(VIRTUAL_B, 2);
        clock.advance(Duration.ofSeconds(11));

        MatchingOrchestrationResult result = orchestration.runTick();

        assertThat(result.createdAttemptIds()).as("result=%s", result).hasSize(2);
        assertThat(attemptMembers(result.createdAttemptIds()))
                .containsExactlyInAnyOrder(List.of(VIRTUAL_A, VIRTUAL_B), List.of(REGULAR_A, REGULAR_B));
    }

    @Test
    void 체험_계정만으로_4인을_채울_수_없으면_일반_회원을_끌어오지_않는다() {
        markVirtual(VIRTUAL_A, VIRTUAL_B);
        enter(VIRTUAL_A, 4);
        enter(VIRTUAL_B, 4);
        enter(REGULAR_A, 4);
        enter(REGULAR_B, 4);
        clock.advance(Duration.ofSeconds(11));

        MatchingOrchestrationResult result = orchestration.runTick();

        assertThat(attemptMembers(result.createdAttemptIds()))
                .as("4명이 한 구간에 있지만 4인 조합은 섞여야만 가능하다")
                .containsExactlyInAnyOrder(List.of(VIRTUAL_A, VIRTUAL_B), List.of(REGULAR_A, REGULAR_B));
    }

    @Test
    void 가상_참가자는_쿨타임이_있어도_신청할_수_있고_제한이_없다고_응답한다() {
        assertThatThrownBy(() -> enter(COOLED, 2)).as("일반 회원은 그대로 막힌다")
                .isInstanceOf(BusinessException.class);

        markVirtual(COOLED);
        jdbc.update("UPDATE members SET manner_temperature = 20.00 WHERE id = ?", COOLED);
        enter(COOLED, 2);

        MatchingRestrictionResponse restrictions = matchingQuery.restrictions(COOLED);
        assertThat(restrictions.cooldown().active()).isFalse();
        assertThat(restrictions.completionLock().active()).isFalse();
        assertThat(restrictions.temperatureLimit().active()).isFalse();
    }

    @Test
    void 쿨타임이_있는_가상_참가자도_조합되고_제안된다() {
        markVirtual(COOLED, VIRTUAL_A);
        enter(COOLED, 2);
        enter(VIRTUAL_A, 2);
        clock.advance(Duration.ofSeconds(11));

        MatchingOrchestrationResult result = orchestration.runTick();

        assertThat(result.failedGroupCount()).as("result=%s", result).isZero();
        assertThat(attemptMembers(result.createdAttemptIds())).containsExactly(List.of(VIRTUAL_A, COOLED));
    }

    // ---- 상태 초기화하기 ----

    @Test
    void 상태_초기화는_같은_계정과_프로필을_두고_매칭_상태만_처음으로_되돌린다() {
        AuthTokenResponse visitor = demoAccounts.login(device(), IP);
        long visitorId = visitor.memberId();
        activateWithCheckin(visitorId);
        jdbc.update("INSERT INTO member_travel_styles (member_id, style_code) VALUES (?, 'FOOD')", visitorId);
        OffsetDateTime expiresAt = jdbc.queryForObject(
                "SELECT demo_expires_at FROM members WHERE id = ?", OffsetDateTime.class, visitorId);
        enter(visitorId, 3);
        List<Long> partners = partnersOf(visitorId);
        assertThat(partners).as("가상 참가자 2명이 함께 들어온다").hasSize(2);
        long partnerA = partners.get(0);
        enter(REGULAR_A, 3);
        clock.advance(Duration.ofSeconds(11));
        MatchingOrchestrationResult proposed = orchestration.runTick();
        assertThat(attemptMembers(proposed.createdAttemptIds()))
                .containsExactly(java.util.stream.Stream.concat(partners.stream(), java.util.stream.Stream.of(visitorId))
                        .sorted().toList());
        long attemptId = proposed.createdAttemptIds().get(0);
        // 체험 중에 생긴 대기 시간·거절 기록·온도 변화.
        jdbc.update("""
                INSERT INTO match_cooldowns (member_id, reason, status, starts_at, expires_at, created_at)
                VALUES (?, 'REJECT', 'ACTIVE', ?, ?, ?)
                """, visitorId, BASE_TIME, BASE_TIME.plusMinutes(10), BASE_TIME);
        jdbc.update("""
                INSERT INTO match_opponent_exclusions (lower_member_id, higher_member_id, lower_checkin_id,
                    higher_checkin_id, source_proposal_id, rejected_by_member_id, created_at)
                SELECT ?, ?, c1.id, c2.id, p.id, ?, ?
                FROM festival_checkins c1, festival_checkins c2, match_proposals p
                WHERE c1.member_id = ? AND c2.member_id = ? AND p.attempt_id = ? LIMIT 1
                """, Math.min(visitorId, partnerA), Math.max(visitorId, partnerA), visitorId, BASE_TIME,
                Math.min(visitorId, partnerA), Math.max(visitorId, partnerA), attemptId);
        assertThat(count("SELECT count(*) FROM match_opponent_exclusions")).as("준비 확인").isOne();
        jdbc.update("UPDATE members SET manner_temperature = 31.00 WHERE id = ?", visitorId);
        int penaltiesBefore = count("SELECT count(*) FROM match_penalty_events");

        var result = demoAccounts.reset(visitorId);

        // 같은 계정·프로필·세션·남은 체험 시간은 그대로다.
        assertThat(result.memberStatus()).isEqualTo("ACTIVE");
        accessPolicy.requireAccessible(visitorId);
        authService.refresh(visitor.refreshToken());
        assertThat(count("SELECT count(*) FROM member_travel_styles WHERE member_id = ?", visitorId)).isOne();
        assertThat(jdbc.queryForObject("SELECT demo_expires_at FROM members WHERE id = ?",
                OffsetDateTime.class, visitorId)).isEqualTo(expiresAt);
        assertThat(count("SELECT count(*) FROM members WHERE demo_kind = 'VISITOR'")).as("새 계정을 만들지 않는다")
                .isOne();

        // 대기 시간·거절 기록·온도는 처음으로 돌아간다.
        assertThat(count("SELECT count(*) FROM match_cooldowns WHERE member_id = ? AND status = 'ACTIVE'",
                visitorId)).isZero();
        assertThat(count("SELECT count(*) FROM match_opponent_exclusions")).isZero();
        assertThat(jdbc.queryForObject("SELECT manner_temperature FROM members WHERE id = ?",
                java.math.BigDecimal.class, visitorId)).isEqualByComparingTo("36.5");

        // 체험자와 가상 참가자의 매칭·체크인은 닫힌다.
        assertThat(jdbc.queryForObject("SELECT status FROM match_attempts WHERE id = ?", String.class, attemptId))
                .isEqualTo("CANCELLED");
        assertThat(count("SELECT count(*) FROM match_proposals WHERE attempt_id = ? AND status = 'SENT'",
                attemptId)).isZero();
        assertThat(poolStatus(visitorId)).isEqualTo("CANCELLED");
        partners.forEach(partner -> assertThat(poolStatus(partner)).isEqualTo("CANCELLED"));
        assertThat(count("SELECT count(*) FROM festival_checkins WHERE member_id = ? AND status = 'ACTIVE'",
                visitorId)).isZero();

        // 새 패널티를 남기지 않고, 일반 회원은 건드리지 않는다.
        assertThat(count("SELECT count(*) FROM match_cooldowns WHERE status = 'ACTIVE' AND member_id <> ?",
                COOLED)).isZero();
        assertThat(count("SELECT count(*) FROM match_penalty_events")).isEqualTo(penaltiesBefore);
        assertThat(count("SELECT count(*) FROM match_cooldowns WHERE member_id = ? AND status = 'ACTIVE'",
                COOLED)).as("일반 회원의 쿨타임").isOne();
        assertThat(poolStatus(REGULAR_A)).isEqualTo("WAITING");
    }

    @Test
    void 체험자는_일반_회원처럼_쿨타임과_매너온도_제한을_받고_초기화하면_바로_다시_신청된다() {
        long visitorId = demoAccounts.login(device(), IP).memberId();
        activateWithCheckin(visitorId);
        jdbc.update("""
                INSERT INTO match_cooldowns (member_id, reason, status, starts_at, expires_at, created_at)
                VALUES (?, 'POOL_CANCEL', 'ACTIVE', ?, ?, ?)
                """, visitorId, BASE_TIME, BASE_TIME.plusMinutes(10), BASE_TIME);

        assertThatThrownBy(() -> enter(visitorId, 2)).as("쿨타임").isInstanceOf(BusinessException.class);
        assertThat(matchingQuery.restrictions(visitorId).cooldown().active()).as("화면에도 대기시간이 보인다")
                .isTrue();
        jdbc.update("UPDATE members SET manner_temperature = 20.00 WHERE id = ?", visitorId);
        jdbc.update("UPDATE match_cooldowns SET status = 'CANCELLED' WHERE member_id = ?", visitorId);
        assertDemoError(() -> enter(visitorId, 2), ErrorCode.MATCHING_TEMPERATURE_RESTRICTED);
        jdbc.update("""
                INSERT INTO match_cooldowns (member_id, reason, status, starts_at, expires_at, created_at)
                VALUES (?, 'POOL_CANCEL', 'ACTIVE', ?, ?, ?)
                """, visitorId, BASE_TIME, BASE_TIME.plusMinutes(10), BASE_TIME);

        demoAccounts.reset(visitorId);

        MatchingRestrictionResponse restrictions = matchingQuery.restrictions(visitorId);
        assertThat(restrictions.cooldown().active()).isFalse();
        assertThat(restrictions.temperatureLimit().active()).isFalse();
        // 초기화는 체크인도 닫으므로 다시 체크인한 뒤 신청한다.
        activateWithCheckin(visitorId);
        enter(visitorId, 2);
        assertThat(poolStatus(visitorId)).isEqualTo("WAITING");
    }

    @Test
    void 체험자가_만남을_마치면_완료_잠금이_걸리고_초기화하면_풀린다() {
        long visitorId = demoAccounts.login(device(), IP).memberId();
        activateWithCheckin(visitorId);
        markVirtual(VIRTUAL_A);
        long groupId = insertConfirmedGroup(visitorId, VIRTUAL_A);
        jdbc.update("UPDATE match_groups SET status = 'COMPLETED', completed_at = ? WHERE id = ?",
                BASE_TIME.plusMinutes(1), groupId);
        jdbc.update("UPDATE match_group_members SET status = 'COMPLETED', arrived_at = ? WHERE group_id = ?",
                BASE_TIME.plusMinutes(1), groupId);
        clock.advance(Duration.ofMinutes(2));

        assertDemoError(() -> enter(visitorId, 2), ErrorCode.MATCHING_COMPLETION_LOCKED);
        assertThat(matchingQuery.restrictions(visitorId).completionLock().active()).isTrue();

        demoAccounts.reset(visitorId);

        assertThat(matchingQuery.restrictions(visitorId).completionLock().active()).isFalse();
        assertThat(jdbc.queryForObject("SELECT status FROM match_groups WHERE id = ?", String.class, groupId))
                .as("만남 이력은 지우지 않는다").isEqualTo("COMPLETED");
        // 가상 참가자는 같은 만남을 했어도 잠기지 않는다. 다음 체험자 매칭에 바로 들어가야 한다.
        // fixture가 체크인을 넣어 둔 회원이다.
        enter(VIRTUAL_A, 2);
        activateWithCheckin(visitorId);
        enter(visitorId, 2);
    }

    @Test
    void 상태_초기화는_패널티_기록과_점수도_지워_다음_취소가_첫_단계부터_다시_시작된다() {
        long visitorId = demoAccounts.login(device(), IP).memberId();
        jdbc.update("""
                INSERT INTO match_penalty_events (member_id, event_type, score_delta, created_at)
                VALUES (?, 'CANCEL', 1, ?), (?, 'NO_SHOW', 2, ?), (?, 'CANCEL', 1, ?)
                """, visitorId, BASE_TIME, visitorId, BASE_TIME, REGULAR_A, BASE_TIME);
        jdbc.update("UPDATE members SET penalty_score = 3 WHERE id = ?", visitorId);

        demoAccounts.reset(visitorId);

        assertThat(count("SELECT count(*) FROM match_penalty_events WHERE member_id = ?", visitorId)).isZero();
        assertThat(count("SELECT penalty_score FROM members WHERE id = ?", visitorId)).isZero();
        assertThat(count("SELECT count(*) FROM match_penalty_events WHERE member_id = ?", REGULAR_A))
                .as("일반 회원 기록").isOne();
    }

    @Test
    void 상태_초기화는_진행_중인_그룹도_닫는다() {
        AuthTokenResponse visitor = demoAccounts.login(device(), IP);
        long visitorId = visitor.memberId();
        markVirtual(VIRTUAL_A);
        long groupId = insertConfirmedGroup(visitorId, VIRTUAL_A);

        demoAccounts.reset(visitorId);

        assertThat(jdbc.queryForObject("SELECT status FROM match_groups WHERE id = ?", String.class, groupId))
                .isEqualTo("CANCELLED");
        assertThat(count("SELECT count(*) FROM match_group_members WHERE group_id = ? AND status = 'CANCELLED'",
                groupId)).isEqualTo(2);
    }

    @Test
    void 일반_회원은_상태_초기화를_쓸_수_없다() {
        assertDemoError(() -> demoAccounts.reset(REGULAR_A), ErrorCode.DEMO_ACCOUNT_REQUIRED);
    }

    @Test
    void 만료된_체험자의_남은_매칭은_정리_작업이_닫는다() {
        AuthTokenResponse visitor = demoAccounts.login(device(), IP);
        activateWithCheckin(visitor.memberId());
        enter(visitor.memberId(), 2);

        clock.advance(Duration.ofHours(24));
        assertThat(expiryCleanup.closeExpired(100)).isOne();

        assertThat(poolStatus(visitor.memberId())).isEqualTo("CANCELLED");
        assertThat(count("SELECT count(*) FROM match_pools WHERE demo_host_member_id = ? AND status = 'WAITING'",
                visitor.memberId())).as("함께 들어온 가상 참가자도 놓아 준다").isZero();
        assertThat(expiryCleanup.closeExpired(100)).as("멱등").isZero();
    }

    // ---- 가상 참가자(docs/33 5.5) ----

    @ParameterizedTest
    @ValueSource(ints = {2, 3, 4})
    void 체험자가_신청하면_희망_인원에_맞춰_가상_참가자가_들어와_함께_매칭된다(int groupSize) {
        long visitorId = activeVisitor();

        enter(visitorId, groupSize);

        List<Long> partners = partnersOf(visitorId);
        assertThat(partners).hasSize(groupSize - 1);
        assertThat(count("SELECT count(DISTINCT collect_window_id) FROM match_pools WHERE member_id = ? "
                + "OR demo_host_member_id = ?", visitorId, visitorId)).as("같은 수집 구간").isOne();
        assertThat(count("SELECT count(*) FROM festival_checkins c JOIN match_pools p ON p.checkin_id = c.id "
                + "WHERE p.demo_host_member_id = ? AND c.festival_id = ? AND c.status = 'ACTIVE'",
                visitorId, FESTIVAL)).as("같은 축제에 새로 체크인").isEqualTo(groupSize - 1);

        clock.advance(Duration.ofSeconds(11));
        MatchingOrchestrationResult result = orchestration.runTick();

        assertThat(attemptMembers(result.createdAttemptIds())).containsExactly(
                java.util.stream.Stream.concat(partners.stream(), java.util.stream.Stream.of(visitorId))
                        .sorted().toList());
    }

    @Test
    void 인원이_적어도_진행을_켜면_희망보다_적은_인원으로도_모여_매칭된다() {
        long visitorId = activeVisitor();
        doReturn(2).when(groupSizes).pick(4, true);

        enter(visitorId, 4);

        List<Long> partners = partnersOf(visitorId);
        assertThat(partners).as("4명 희망이지만 이번에는 2명이 모인다").hasSize(1);
        clock.advance(Duration.ofSeconds(11));
        MatchingOrchestrationResult result = orchestration.runTick();
        assertThat(attemptMembers(result.createdAttemptIds()))
                .containsExactly(java.util.stream.Stream.of(visitorId, partners.get(0)).sorted().toList());
        assertThat(jdbc.queryForObject("SELECT target_group_size FROM match_attempts WHERE id = ?", Integer.class,
                result.createdAttemptIds().get(0))).isEqualTo(2);
    }

    @Test
    void 가상_참가자는_제안을_자동_수락하고_그룹_확정_10초_뒤_도착한다() {
        long visitorId = activeVisitor();
        enter(visitorId, 3);
        List<Long> partners = partnersOf(visitorId);
        clock.advance(Duration.ofSeconds(11));
        long attemptId = orchestration.runTick().createdAttemptIds().get(0);

        partnerAutomation.respondToProposals();
        assertThat(count("SELECT count(*) FROM match_proposals WHERE attempt_id = ? AND status = 'ACCEPTED'",
                attemptId)).as("가상 참가자 2명 수락").isEqualTo(2);
        assertThat(proposalStatus(attemptId, visitorId)).as("체험자는 직접 고른다").isEqualTo("SENT");

        proposalActions.respond(visitorId, proposalId(attemptId, visitorId), MatchProposalActionRequest.Action.ACCEPT);
        long groupId = groupOf(visitorId);

        clock.advance(Duration.ofSeconds(9));
        partnerAutomation.arriveDueMembers();
        assertThat(arrivedCount(groupId)).as("10초 전에는 도착하지 않는다").isZero();

        clock.advance(Duration.ofSeconds(1));
        partnerAutomation.arriveDueMembers();
        assertThat(jdbc.queryForList("SELECT member_id FROM match_group_members WHERE group_id = ? "
                + "AND status = 'ARRIVED' ORDER BY member_id", Long.class, groupId)).isEqualTo(partners);
        assertThat(count("SELECT count(*) FROM match_group_members WHERE group_id = ? AND member_id = ? "
                + "AND status = 'JOINED'", groupId, visitorId)).as("체험자는 직접 도착한다").isOne();
    }

    @Test
    void 체험자가_거절하고_다시_신청하면_새로_들어온_가상_참가자와_다시_매칭된다() {
        long visitorId = activeVisitor();
        enter(visitorId, 3);
        clock.advance(Duration.ofSeconds(11));
        long attemptId = orchestration.runTick().createdAttemptIds().get(0);
        partnerAutomation.respondToProposals();

        proposalActions.respond(visitorId, proposalId(attemptId, visitorId), MatchProposalActionRequest.Action.REJECT);
        partnerAutomation.releaseOrphanPools();

        assertThat(count("SELECT count(*) FROM match_groups")).as("가상 참가자끼리 진행하지 않는다").isZero();
        assertThat(count("SELECT count(*) FROM match_pools WHERE status IN ('WAITING', 'LOCKED', 'PROPOSED') "
                + "AND member_id IN (SELECT id FROM members WHERE demo_kind = 'VIRTUAL')")).as("모두 풀려난다").isZero();

        // 거절 쿨타임이 끝났다고 보고 같은 체크인으로 다시 신청한다.
        jdbc.update("UPDATE match_cooldowns SET status = 'CANCELLED' WHERE member_id = ?", visitorId);
        clock.advance(Duration.ofSeconds(5));
        enter(visitorId, 3);
        clock.advance(Duration.ofSeconds(11));
        MatchingOrchestrationResult again = orchestration.runTick();

        assertThat(again.createdAttemptIds()).as("거절 제외는 예전 체크인에만 걸린다").hasSize(1);
        assertThat(attemptMembers(again.createdAttemptIds()).get(0)).contains(visitorId).hasSize(3);
    }

    @Test
    void 체험자가_탐색을_취소하면_가상_참가자끼리_묶이지_않고_풀려난다() {
        long visitorId = activeVisitor();
        enter(visitorId, 3);
        poolCancellation.cancel(visitorId);
        clock.advance(Duration.ofSeconds(11));

        MatchingOrchestrationResult result = orchestration.runTick();

        assertThat(result.createdAttemptIds()).as("가상 참가자만 남은 구간은 조합하지 않는다").isEmpty();
        assertThat(result.failedGroupCount()).isZero();
        partnerAutomation.releaseOrphanPools();
        assertThat(count("SELECT count(*) FROM match_pools WHERE demo_host_member_id = ? AND status = 'WAITING'",
                visitorId)).isZero();
    }

    @Test
    void 두_체험자가_함께_신청해도_각자의_가상_참가자와만_묶인다() {
        long first = activeVisitor();
        long second = activeVisitor();
        enter(first, 3);
        enter(second, 3);
        clock.advance(Duration.ofSeconds(11));

        MatchingOrchestrationResult result = orchestration.runTick();

        assertThat(result.createdAttemptIds()).hasSize(2);
        for (List<Long> members : attemptMembers(result.createdAttemptIds())) {
            long visitor = members.contains(first) ? first : second;
            assertThat(members).as("다른 체험자와 섞이지 않는다").doesNotContain(visitor == first ? second : first);
            members.stream().filter(member -> member != visitor).forEach(member -> assertThat(count(
                    "SELECT count(*) FROM match_pools WHERE member_id = ? AND demo_host_member_id = ?",
                    member, visitor)).isOne());
        }
    }

    @Test
    void 가상_참가자가_모자라면_체험자의_신청도_되돌리고_잠시_후_다시_안내한다() {
        long visitorId = activeVisitor();
        // 9명 중 1명만 남긴다(나머지는 다른 체험 매칭에 들어가 있다고 본다). 3인 신청에는 2명이 필요하다.
        jdbc.update("UPDATE members SET demo_kind = NULL WHERE demo_kind = 'VIRTUAL' AND provider_user_id <> 'virtual-01'");

        assertDemoError(() -> enter(visitorId, 3), ErrorCode.DEMO_PARTNERS_BUSY);

        assertThat(count("SELECT count(*) FROM match_pools WHERE member_id = ?", visitorId)).isZero();
        enter(visitorId, 2);
        assertThat(partnersOf(visitorId)).hasSize(1);
    }

    @Test
    void 일반_회원의_신청에는_가상_참가자가_반응하지_않는다() {
        enter(REGULAR_A, 3);

        assertThat(count("SELECT count(*) FROM match_pools WHERE member_id IN "
                + "(SELECT id FROM members WHERE demo_kind = 'VIRTUAL')")).isZero();
    }

    @Test
    void 상태_초기화는_대기_중인_가상_참가자도_놓아_준다() {
        long visitorId = activeVisitor();
        enter(visitorId, 4);

        demoAccounts.reset(visitorId);

        assertThat(count("SELECT count(*) FROM match_pools WHERE demo_host_member_id = ? AND status = 'WAITING'",
                visitorId)).isZero();
    }

    // ---- 글쓰기 차단 ----

    @Test
    void 체험_계정은_댓글과_문의를_쓸_수_없다() {
        markVirtual(VIRTUAL_A);
        assertDemoError(() -> comments.create(VIRTUAL_A, new ContentTarget(ContentTargetType.FESTIVAL, FESTIVAL), "hi"),
                ErrorCode.DEMO_ACCOUNT_WRITE_RESTRICTED);
        assertDemoError(() -> writeGuard.requireNotDemo(VIRTUAL_A), ErrorCode.DEMO_ACCOUNT_WRITE_RESTRICTED);
        writeGuard.requireNotDemo(REGULAR_A);
    }

    // ---- helpers ----

    private static String device() {
        return UUID.randomUUID().toString();
    }

    private void markVirtual(long... memberIds) {
        for (long memberId : memberIds) {
            jdbc.update("UPDATE members SET provider = 'DEMO', demo_kind = 'VIRTUAL' WHERE id = ?", memberId);
        }
    }

    /** 체험자가 프로필을 마치고 축제에 체크인한 상태. 화면 흐름은 프론트 테스트가 다룬다. */
    private void activateWithCheckin(long memberId) {
        jdbc.update("UPDATE members SET status = 'ACTIVE' WHERE id = ?", memberId);
        jdbc.update("""
                INSERT INTO festival_checkins
                    (member_id, festival_id, distance_meters, status, checked_in_at, expires_at, created_at, updated_at)
                VALUES (?, ?, 0, 'ACTIVE', ?, ?, ?, ?)
                """, memberId, FESTIVAL, BASE_TIME.minusMinutes(5), BASE_TIME.plusMinutes(55),
                BASE_TIME.minusMinutes(5), BASE_TIME.minusMinutes(5));
    }

    private long insertConfirmedGroup(long... memberIds) {
        Long attemptId = jdbc.queryForObject("""
                INSERT INTO match_attempts (festival_id, target_group_size, status, created_by, score,
                                            started_at, expires_at, created_at, updated_at)
                VALUES (?, ?, 'CONFIRMED', 'SCHEDULER', 0, ?, ?, ?, ?) RETURNING id
                """, Long.class, FESTIVAL, memberIds.length, BASE_TIME, BASE_TIME.plusSeconds(30),
                BASE_TIME, BASE_TIME);
        Long groupId = jdbc.queryForObject("""
                INSERT INTO match_groups (attempt_id, festival_id, status, confirmed_member_count,
                                          confirmed_at, created_at, updated_at)
                VALUES (?, ?, 'CONFIRMED', ?, ?, ?, ?) RETURNING id
                """, Long.class, attemptId, FESTIVAL, memberIds.length, BASE_TIME, BASE_TIME, BASE_TIME);
        for (long memberId : memberIds) {
            jdbc.update("""
                    INSERT INTO match_group_members
                        (group_id, member_id, status, allow_minimum_two, created_at, updated_at)
                    VALUES (?, ?, 'JOINED', TRUE, ?, ?)
                    """, groupId, memberId, BASE_TIME, BASE_TIME);
        }
        return groupId;
    }

    private void enter(long memberId, int groupSize) {
        entryService.enter(memberId, new MatchPoolEntryRequest(FESTIVAL, groupSize, true, List.of()));
    }

    private List<List<Long>> attemptMembers(List<Long> attemptIds) {
        return attemptIds.stream()
                .map(attemptId -> jdbc.queryForList(
                        "SELECT member_id FROM match_attempt_members WHERE attempt_id = ? ORDER BY member_id",
                        Long.class, attemptId))
                .toList();
    }

    /** 프로필을 마치고 축제에 체크인한 체험자. 기기마다 새 계정이 생긴다. */
    private long activeVisitor() {
        long visitorId = demoAccounts.login(device(), "198.51.100." + (int) (Math.random() * 200)).memberId();
        activateWithCheckin(visitorId);
        return visitorId;
    }

    private long proposalId(long attemptId, long memberId) {
        return jdbc.queryForObject("SELECT id FROM match_proposals WHERE attempt_id = ? AND member_id = ?",
                Long.class, attemptId, memberId);
    }

    private String proposalStatus(long attemptId, long memberId) {
        return jdbc.queryForObject("SELECT status FROM match_proposals WHERE attempt_id = ? AND member_id = ?",
                String.class, attemptId, memberId);
    }

    private long groupOf(long memberId) {
        return jdbc.queryForObject("SELECT group_id FROM match_group_members WHERE member_id = ?",
                Long.class, memberId);
    }

    private int arrivedCount(long groupId) {
        return count("SELECT count(*) FROM match_group_members WHERE group_id = ? AND status = 'ARRIVED'", groupId);
    }

    /** 이 체험자를 위해 들어온 가상 참가자. */
    private List<Long> partnersOf(long visitorId) {
        return jdbc.queryForList("SELECT member_id FROM match_pools WHERE demo_host_member_id = ? AND status = 'WAITING' "
                + "ORDER BY member_id", Long.class, visitorId);
    }

    private String poolStatus(long memberId) {
        return jdbc.queryForObject(
                "SELECT status FROM match_pools WHERE member_id = ? ORDER BY id DESC LIMIT 1",
                String.class, memberId);
    }

    private int count(String sql, Object... args) {
        Integer value = jdbc.queryForObject(sql, Integer.class, args);
        return value == null ? 0 : value;
    }

    private static void assertDemoError(ThrowingCallable call, ErrorCode expected) {
        assertThatThrownBy(call)
                .isInstanceOfSatisfying(BusinessException.class,
                        exception -> assertThat(exception.getErrorCode()).isEqualTo(expected));
    }

    static class MutableClock extends Clock {
        private final ZoneId zone = ZoneId.of("Asia/Seoul");
        private volatile Instant instant = BASE_TIME.toInstant();

        void reset(Instant value) {
            this.instant = value;
        }

        void advance(Duration amount) {
            this.instant = this.instant.plus(amount);
        }

        @Override public ZoneId getZone() {
            return zone;
        }

        @Override public Clock withZone(ZoneId targetZone) {
            return this;
        }

        @Override public Instant instant() {
            return instant;
        }
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class MutableClockConfiguration {
        @Bean @Primary MutableClock mutableDemoClock() {
            return new MutableClock();
        }
    }
}
