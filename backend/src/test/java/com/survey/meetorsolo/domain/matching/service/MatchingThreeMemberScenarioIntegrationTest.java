package com.survey.meetorsolo.domain.matching.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.jdbc.Sql;
import org.springframework.test.context.jdbc.SqlConfig;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

/**
 * dev 서버에서 "3명이 같은 희망 인원으로 동시에 신청했는데 아무 일도 일어나지 않는다"고 보고된
 * 상황을 코드 경로로 재현한다.
 *
 * <p>조합 경로는 scheduler tick 하나뿐이다. 예전에는 pool entry trigger 경로도 함께 태웠으나,
 * 그 경로가 유효한 조합이 처음 생기는 순간 즉시 소진시켜 궁합 점수가 개입할 수 없게 만들어
 * 제거했다. tick이 proposal을 만들면 조합 로직에는 문제가 없고 원인이 배포 환경에 있다는 뜻이다.
 */
@SpringBootTest(properties = {
        "spring.jpa.hibernate.ddl-auto=validate",
        "app.matching.scheduler.enabled=false",
        "app.matching.no-show-scheduler.enabled=false",
        "app.matching.scoring.jaccard-weight=0.70",
        "app.matching.scoring.embedding-weight=0.30"
})
@Testcontainers
@Import(MatchingThreeMemberScenarioIntegrationTest.FixedInputs.class)
@Sql(scripts = {"/fixtures/matching-engine-cleanup.sql", "/fixtures/matching-engine-foundation.sql"},
        config = @SqlConfig(transactionMode = SqlConfig.TransactionMode.ISOLATED))
class MatchingThreeMemberScenarioIntegrationTest {

    private static final String TOKEN = "three-member-fixed-token";
    private static final java.time.OffsetDateTime WINDOW_STARTED_AT =
            java.time.OffsetDateTime.of(2026, 7, 17, 14, 59, 40, 0, java.time.ZoneOffset.ofHours(9));
    private static final java.time.OffsetDateTime WINDOW_ENDS_AT =
            java.time.OffsetDateTime.of(2026, 7, 17, 14, 59, 50, 0, java.time.ZoneOffset.ofHours(9));
    /** 같은 축제(9100001)에 유효한 ACTIVE check-in을 가진 회원 3명. */
    private static final String TRIO = "9110001,9110002,9110006";

    @Container @ServiceConnection static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>(
            DockerImageName.parse("pgvector/pgvector:pg16").asCompatibleSubstituteFor("postgres"));

    @Autowired MatchingOrchestrationService schedulerOrchestration;
    @Autowired JdbcTemplate jdbc;

    @Test void 희망인원_3명인_회원_3명이_대기하면_scheduler_tick이_proposal을_만든다() {
        prepareTrio(3);

        MatchingOrchestrationResult result = schedulerOrchestration.runTick();

        assertThat(result.createdAttemptIds()).as("result=%s", result).hasSize(1);
        assertThat(result.failedGroupCount()).as("result=%s", result).isZero();
        assertProposedTrio(result.createdAttemptIds().get(0), 3);
    }

    @Test void 희망인원_4명인_회원_3명은_최소_2인에_동의하지_않으면_그룹이_되지_않는다() {
        prepareTrio(4);
        jdbc.update("UPDATE match_pools SET allow_minimum_two=FALSE WHERE member_id IN (" + TRIO + ")");

        MatchingOrchestrationResult result = schedulerOrchestration.runTick();

        assertThat(result.createdAttemptIds()).as("result=%s", result).isEmpty();
        assertThat(result.failedGroupCount()).as("result=%s", result).isZero();
        assertThat(result.claimedCount()).as("result=%s", result).isEqualTo(3);
        assertThat(result.releasedCount()).as("result=%s", result).isEqualTo(3);
    }

    /**
     * 희망 인원은 상한이다(docs/05). 예전 기대값은 "그룹이 되지 않는다"였는데, fixture가 세 명 모두
     * 최소 2인에 동의한 상태라 정책상으로는 3인 그룹이 맞다. proposal 생성이 옛 규칙으로 거절하던
     * 결함 때문에 통과하고 있었다.
     */
    @Test void 희망인원_4명인_회원_3명이_최소_2인에_동의하면_3인_proposal을_만든다() {
        prepareTrio(4);

        MatchingOrchestrationResult result = schedulerOrchestration.runTick();

        assertThat(result.createdAttemptIds()).as("result=%s", result).hasSize(1);
        assertThat(result.failedGroupCount()).as("result=%s", result).isZero();
        assertProposedTrio(result.createdAttemptIds().get(0), 3);
    }

    /**
     * 회원 3명만 WAITING으로 남기고 차단·쿨타임·거절 이력을 모두 비운다.
     * fixture는 9110001-9110006 차단과 9110007 쿨타임을 넣어 두므로 그대로 두면 후보가 모자란다.
     */
    private void prepareTrio(int preferredGroupSize) {
        jdbc.update("DELETE FROM user_blocks");
        jdbc.update("DELETE FROM match_cooldowns");
        jdbc.update("DELETE FROM match_opponent_exclusions");
        jdbc.update("UPDATE match_pools SET status='PROPOSED' WHERE member_id NOT IN (" + TRIO + ")");
        jdbc.update("UPDATE match_pools SET preferred_group_size=?, status='WAITING' "
                + "WHERE member_id IN (" + TRIO + ")", preferredGroupSize);
        stampEndedCollectionWindow();
    }

    /**
     * SQL로 직접 넣은 pool을 <b>이미 수집이 끝난 구간</b>에 넣는다.
     *
     * <p>수집 구간은 신청 경로에서 만들어진다. fixture로 pool만 넣으면 구간이 없어 tick이
     * 평가하지 못하고, 구간을 새로 열면 수집 시간이 남아 있어 역시 평가되지 않는다. 이 테스트의
     * 관심사는 조합 로직이므로 수집은 끝난 상태로 둔다.
     */
    private void stampEndedCollectionWindow() {
        jdbc.update("DELETE FROM match_collection_windows");
        jdbc.update("INSERT INTO match_collection_windows"
                + "(festival_id,started_at,ends_at,status,created_at,updated_at) "
                + "SELECT DISTINCT festival_id, ?, ?, 'COLLECTED', ?, ? FROM match_pools",
                WINDOW_STARTED_AT, WINDOW_ENDS_AT, WINDOW_STARTED_AT, WINDOW_STARTED_AT);
        jdbc.update("UPDATE match_pools p SET collect_window_id = "
                + "(SELECT w.id FROM match_collection_windows w WHERE w.festival_id = p.festival_id)");
    }

    private void assertProposedTrio(long attemptId, int targetGroupSize) {
        assertThat(jdbc.queryForObject(
                "SELECT target_group_size FROM match_attempts WHERE id=?", Integer.class, attemptId))
                .isEqualTo(targetGroupSize);
        assertThat(jdbc.queryForObject(
                "SELECT count(*) FROM match_proposals WHERE attempt_id=? AND proposal_round=1",
                Integer.class, attemptId))
                .isEqualTo(targetGroupSize);
        assertThat(jdbc.queryForObject(
                "SELECT count(*) FROM match_pools WHERE status='PROPOSED' AND member_id IN (" + TRIO + ")",
                Integer.class))
                .isEqualTo(targetGroupSize);
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class FixedInputs {
        @Bean @Primary Clock fixedMatchingClock() {
            return Clock.fixed(Instant.parse("2026-07-17T06:00:00Z"), ZoneId.of("Asia/Seoul"));
        }
        @Bean @Primary MatchingLockTokenGenerator fixedMatchingTokenGenerator() { return () -> TOKEN; }
    }
}
