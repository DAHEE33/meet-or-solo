package com.survey.meetorsolo.domain.demo.service;

import com.survey.meetorsolo.domain.matching.dto.MatchProposalActionRequest;
import com.survey.meetorsolo.domain.matching.entity.MatchProposal;
import com.survey.meetorsolo.domain.matching.service.MatchArrivalService;
import com.survey.meetorsolo.domain.matching.service.MatchProposalActionService;
import java.time.Clock;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * 가상 참가자가 사람 대신 하는 동작(docs/33 5.5). 제안 수락, 상태방 도착, 남은 대기 정리다.
 *
 * <p>모든 동작은 체험자와 같은 일반 경로({@link MatchProposalActionService},
 * {@link MatchArrivalService})로 한다. 상태방 이벤트·알림·완료 판정이 실제 사용자 때와 똑같이 돈다.
 *
 * <p>한 건이 실패해도 나머지는 계속한다. 다음 실행에서 다시 시도된다.
 */
@Service
public class DemoPartnerAutomationService {

    private static final Logger log = LoggerFactory.getLogger(DemoPartnerAutomationService.class);

    /** 그룹 확정 뒤 가상 참가자가 도착하기까지의 시간(2026-12-23 결정). */
    public static final Duration ARRIVAL_DELAY = Duration.ofSeconds(10);

    /**
     * 가상 참가자에게 온 응답 대기 제안. {@code has_real}은 같은 attempt·round에 아직 남아 있는
     * 사람(체험자)이 있는지다. 인원 미달 확인에서 사람이 없으면 진행하지 않는다.
     */
    private static final String PENDING_PROPOSALS = """
            SELECT p.id, p.member_id, p.proposal_type,
                   EXISTS (
                       SELECT 1 FROM match_proposals other
                       JOIN members om ON om.id = other.member_id
                       WHERE other.attempt_id = p.attempt_id
                         AND other.proposal_round = p.proposal_round
                         AND other.status IN ('SENT', 'ACCEPTED')
                         AND om.demo_kind IS DISTINCT FROM 'VIRTUAL'
                   ) AS has_real
            FROM match_proposals p
            JOIN members m ON m.id = p.member_id AND m.demo_kind = 'VIRTUAL'
            WHERE p.status = 'SENT' AND p.expires_at > ?
            ORDER BY p.id
            """;

    /** 확정된 지 {@link #ARRIVAL_DELAY}가 지났고, 체험자가 아직 방에 있는 상태방의 가상 참가자. */
    private static final String DUE_ARRIVALS = """
            SELECT gm.member_id FROM match_group_members gm
            JOIN match_groups g ON g.id = gm.group_id
            JOIN members m ON m.id = gm.member_id AND m.demo_kind = 'VIRTUAL'
            WHERE g.status IN ('CONFIRMED', 'IN_PROGRESS')
              AND gm.status IN ('JOINED', 'ARRIVAL_TIME_SELECTED')
              AND g.confirmed_at <= ?
              AND EXISTS (
                  SELECT 1 FROM match_group_members real_member
                  JOIN members rm ON rm.id = real_member.member_id
                  WHERE real_member.group_id = g.id
                    AND rm.demo_kind IS DISTINCT FROM 'VIRTUAL'
                    AND real_member.status IN ('JOINED', 'ARRIVAL_TIME_SELECTED', 'ARRIVED'))
            ORDER BY g.id, gm.id
            """;

    private final MatchProposalActionService proposalActions;
    private final MatchArrivalService arrivals;
    private final JdbcTemplate jdbc;
    private final Clock clock;

    public DemoPartnerAutomationService(MatchProposalActionService proposalActions, MatchArrivalService arrivals,
            JdbcTemplate jdbc, Clock clock) {
        this.proposalActions = proposalActions;
        this.arrivals = arrivals;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /** 한 번 실행. 스케줄러가 짧은 주기로 부른다. */
    public void runOnce() {
        releaseOrphanPools();
        respondToProposals();
        arriveDueMembers();
    }

    /**
     * 체험자가 매칭을 취소·거절했거나 탐색이 끝나 혼자 남은 가상 참가자 대기를 닫는다. 그대로 두면
     * 60초 동안 다음 체험자에게 쓰이지 못한다.
     */
    public int releaseOrphanPools() {
        OffsetDateTime now = OffsetDateTime.now(clock);
        return jdbc.update("""
                UPDATE match_pools partner SET status = 'CANCELLED', updated_at = ?
                WHERE partner.status = 'WAITING'
                  AND partner.demo_host_member_id IS NOT NULL
                  AND NOT EXISTS (
                      SELECT 1 FROM match_pools host
                      WHERE host.member_id = partner.demo_host_member_id
                        AND host.status IN ('WAITING', 'LOCKED', 'PROPOSED'))
                """, now);
    }

    /** 첫 제안은 항상 수락한다. 인원 미달 확인은 체험자가 남아 있을 때만 진행한다. */
    public void respondToProposals() {
        OffsetDateTime now = OffsetDateTime.now(clock);
        List<PendingProposal> pending = jdbc.query(PENDING_PROPOSALS, (rs, rowNum) -> new PendingProposal(
                rs.getLong("id"), rs.getLong("member_id"),
                MatchProposal.TYPE_INITIAL_MATCH.equals(rs.getString("proposal_type")) || rs.getBoolean("has_real")
                        ? MatchProposalActionRequest.Action.ACCEPT
                        : MatchProposalActionRequest.Action.CANCEL_CURRENT_MEMBERS), now);
        for (PendingProposal proposal : pending) {
            try {
                proposalActions.respond(proposal.memberId(), proposal.proposalId(), proposal.action());
            } catch (RuntimeException exception) {
                // 체험자가 먼저 거절해 attempt가 끝난 경우 등. 다음 실행에서는 조회되지 않는다.
                log.debug("가상 참가자 제안 응답을 건너뜁니다. proposalId={}, memberId={}",
                        proposal.proposalId(), proposal.memberId(), exception);
            }
        }
    }

    private record PendingProposal(long proposalId, long memberId, MatchProposalActionRequest.Action action) {
    }

    /** 확정 10초 뒤 도착한다. 좌표를 보내지 않으므로 거리 검증 없이 도착 처리된다. */
    public void arriveDueMembers() {
        OffsetDateTime dueBefore = OffsetDateTime.now(clock).minus(ARRIVAL_DELAY);
        for (Long memberId : jdbc.queryForList(DUE_ARRIVALS, Long.class, dueBefore)) {
            try {
                arrivals.arrive(memberId, null);
            } catch (RuntimeException exception) {
                log.warn("가상 참가자 도착 처리에 실패했습니다. memberId={}", memberId, exception);
            }
        }
    }
}
