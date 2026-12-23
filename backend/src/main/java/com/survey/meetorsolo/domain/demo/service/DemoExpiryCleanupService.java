package com.survey.meetorsolo.domain.demo.service;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 만료된 체험자의 남은 매칭·체크인을 닫는다(docs/33 5.1).
 *
 * <p>만료된 체험자는 로그인할 수 없어 스스로 정리할 수 없다. 진행 중인 그룹이 남으면 함께 묶인
 * 가상 참가자가 다음 체험 신청에 쓰이지 못한다.
 *
 * <p>회원 행은 지우지 않는다. 매칭·신고·알림 기록이 {@code members}를 {@code RESTRICT}로
 * 참조하고, 만료된 계정은 이미 어떤 경로로도 들어올 수 없다.
 */
@Service
public class DemoExpiryCleanupService {

    private final JdbcTemplate jdbc;
    private final DemoMatchingStateCleaner matchingCleaner;
    private final Clock clock;

    public DemoExpiryCleanupService(JdbcTemplate jdbc, DemoMatchingStateCleaner matchingCleaner, Clock clock) {
        this.jdbc = jdbc;
        this.matchingCleaner = matchingCleaner;
        this.clock = clock;
    }

    /** @return 정리한 체험자 수 */
    @Transactional
    public int closeExpired(int limit) {
        OffsetDateTime now = OffsetDateTime.now(clock);
        List<Long> expired = jdbc.queryForList("""
                SELECT m.id FROM members m
                WHERE m.demo_kind = 'VISITOR'
                  AND m.demo_expires_at <= ?
                  AND (EXISTS (SELECT 1 FROM match_pools p
                               WHERE p.member_id = m.id AND p.status IN ('WAITING', 'LOCKED', 'PROPOSED'))
                    OR EXISTS (SELECT 1 FROM match_group_members gm
                               WHERE gm.member_id = m.id
                                 AND gm.status IN ('JOINED', 'ARRIVAL_TIME_SELECTED', 'ARRIVED'))
                    OR EXISTS (SELECT 1 FROM festival_checkins c
                               WHERE c.member_id = m.id AND c.status = 'ACTIVE'))
                ORDER BY m.id
                LIMIT ?
                """, Long.class, now, limit);
        expired.forEach(memberId -> matchingCleaner.close(memberId, now));
        return expired.size();
    }
}
