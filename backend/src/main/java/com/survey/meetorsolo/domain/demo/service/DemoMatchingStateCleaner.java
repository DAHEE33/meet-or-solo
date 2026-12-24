package com.survey.meetorsolo.domain.demo.service;

import java.time.OffsetDateTime;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 체험자의 진행 중인 매칭 상태를 <b>패널티 없이</b> 닫는다(docs/33 5.3).
 *
 * <p>일반 취소 경로({@code MatchPoolCancellationService}, {@code MatchCancellationService})를 쓰지
 * 않는다. 그 경로는 쿨타임·패널티·매너온도를 남기는데, [상태 초기화하기]는 아무 기록도 남기지
 * 않아야 한다.
 *
 * <p><b>체험 계정 행만 건드린다.</b> 같은 제안·그룹에 엮인 회원 중 {@code demo_kind}가 있는
 * 회원(체험자·가상 참가자)만 정리한다. 체험 계정은 일반 회원과 매칭되지 않지만, 만약 섞였더라도
 * 일반 회원의 상태는 바꾸지 않는다.
 */
@Component
public class DemoMatchingStateCleaner {

    /** 이 체험자가 들어 있는 진행 중 attempt. */
    private static final String OPEN_ATTEMPTS = """
            SELECT DISTINCT am.attempt_id FROM match_attempt_members am
            JOIN match_attempts a ON a.id = am.attempt_id
            WHERE am.member_id = ?
              AND a.status IN ('CREATED', 'PROPOSING', 'WAITING_RESPONSES', 'INSUFFICIENT_MEMBERS')
            """;

    /** 이 체험자가 들어 있는 진행 중 group. */
    private static final String OPEN_GROUPS = """
            SELECT gm.group_id FROM match_group_members gm
            JOIN match_groups g ON g.id = gm.group_id
            WHERE gm.member_id = ?
              AND g.status IN ('CONFIRMED', 'IN_PROGRESS')
            """;

    private static final String DEMO_MEMBERS = "SELECT id FROM members WHERE demo_kind IS NOT NULL";

    private final JdbcTemplate jdbc;

    public DemoMatchingStateCleaner(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void close(long memberId, OffsetDateTime now) {
        // 순서가 중요하다. attempt·group을 먼저 닫으면 "진행 중" 조회가 비어 나머지를 찾지 못한다.
        jdbc.update("""
                UPDATE match_proposals SET status = 'EXPIRED', updated_at = ?
                WHERE status = 'SENT'
                  AND attempt_id IN (%s)
                  AND member_id IN (%s)
                """.formatted(OPEN_ATTEMPTS, DEMO_MEMBERS), now, memberId);
        jdbc.update("""
                UPDATE match_pools SET status = 'CANCELLED', updated_at = ?
                WHERE status IN ('WAITING', 'LOCKED', 'PROPOSED')
                  AND member_id IN (%s)
                  AND (member_id = ? OR demo_host_member_id = ? OR member_id IN (
                      SELECT am.member_id FROM match_attempt_members am WHERE am.attempt_id IN (%s)))
                """.formatted(DEMO_MEMBERS, OPEN_ATTEMPTS), now, memberId, memberId, memberId);
        jdbc.update("""
                UPDATE match_attempts SET status = 'CANCELLED', updated_at = ?
                WHERE id IN (%s)
                """.formatted(OPEN_ATTEMPTS), now, memberId);
        jdbc.update("""
                UPDATE match_group_members SET status = 'CANCELLED', cancelled_at = ?, updated_at = ?
                WHERE status IN ('JOINED', 'ARRIVAL_TIME_SELECTED', 'ARRIVED')
                  AND group_id IN (%s)
                  AND member_id IN (%s)
                """.formatted(OPEN_GROUPS, DEMO_MEMBERS), now, now, memberId);
        jdbc.update("""
                UPDATE match_groups SET status = 'CANCELLED', cancelled_at = ?, updated_at = ?
                WHERE status IN ('CONFIRMED', 'IN_PROGRESS')
                  AND id IN (SELECT gm.group_id FROM match_group_members gm WHERE gm.member_id = ?)
                  AND NOT EXISTS (
                      SELECT 1 FROM match_group_members other
                      WHERE other.group_id = match_groups.id
                        AND other.status IN ('JOINED', 'ARRIVAL_TIME_SELECTED', 'ARRIVED'))
                """, now, now, memberId);
        jdbc.update("""
                UPDATE festival_checkins SET status = 'CANCELLED', updated_at = ?
                WHERE member_id = ? AND status = 'ACTIVE'
                """, now, memberId);
    }
}
