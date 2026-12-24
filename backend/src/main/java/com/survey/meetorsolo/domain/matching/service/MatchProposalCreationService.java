package com.survey.meetorsolo.domain.matching.service;

import com.survey.meetorsolo.domain.matching.entity.MatchAttempt;
import com.survey.meetorsolo.domain.matching.entity.MatchAttemptMember;
import com.survey.meetorsolo.domain.matching.entity.MatchPool;
import com.survey.meetorsolo.domain.matching.entity.MatchProposal;
import com.survey.meetorsolo.domain.matching.event.MatchingStateChangedEvent;
import com.survey.meetorsolo.domain.matching.group.MatchGroupCombination;
import com.survey.meetorsolo.domain.matching.group.MatchGroupComposer;
import com.survey.meetorsolo.domain.matching.group.MatchingCandidate;
import com.survey.meetorsolo.domain.matching.repository.MatchAttemptMemberRepository;
import com.survey.meetorsolo.domain.matching.repository.MatchAttemptRepository;
import com.survey.meetorsolo.domain.matching.repository.MatchPoolRepository;
import com.survey.meetorsolo.domain.matching.repository.MatchProposalRepository;
import com.survey.meetorsolo.domain.matching.scoring.MemberScoreBreakdown;
import com.survey.meetorsolo.domain.matching.scoring.PairCompatibilityScorer;
import com.survey.meetorsolo.domain.matching.scoring.PairScore;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MatchProposalCreationService {
    private final MatchPoolRepository poolRepository;
    private final MatchAttemptRepository attemptRepository;
    private final MatchAttemptMemberRepository memberRepository;
    private final MatchProposalRepository proposalRepository;
    private final PairCompatibilityScorer pairScorer;
    private final JdbcTemplate jdbcTemplate;
    private final ApplicationEventPublisher eventPublisher;
    private final MatchOpponentExclusionService opponentExclusions;
    private final MatchMemberPairLockService memberPairLocks;

    public MatchProposalCreationService(MatchPoolRepository poolRepository, MatchAttemptRepository attemptRepository,
            MatchAttemptMemberRepository memberRepository, MatchProposalRepository proposalRepository,
            PairCompatibilityScorer pairScorer, JdbcTemplate jdbcTemplate, ApplicationEventPublisher eventPublisher,
            MatchOpponentExclusionService opponentExclusions,
            MatchMemberPairLockService memberPairLocks) {
        this.poolRepository = poolRepository; this.attemptRepository = attemptRepository;
        this.memberRepository = memberRepository; this.proposalRepository = proposalRepository;
        this.pairScorer = pairScorer; this.jdbcTemplate = jdbcTemplate; this.eventPublisher = eventPublisher;
        this.opponentExclusions = opponentExclusions;
        this.memberPairLocks = memberPairLocks;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public MatchProposalCreationResult createInitial(MatchGroupCombination group, String lockToken,
                                                      OffsetDateTime now, Duration proposalTimeout) {
        return createInitial(group, lockToken, now, proposalTimeout, MatchAttempt.CREATED_BY_SCHEDULER);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public MatchProposalCreationResult createInitial(
            MatchGroupCombination group,
            String lockToken,
            OffsetDateTime now,
            Duration proposalTimeout,
            String createdBy
    ) {
        Objects.requireNonNull(group, "group은 필수입니다.");
        Objects.requireNonNull(now, "now는 필수입니다.");
        if (lockToken == null || lockToken.isBlank()) throw new IllegalArgumentException("lockToken은 필수입니다.");
        if (proposalTimeout == null || proposalTimeout.isZero() || proposalTimeout.isNegative()) {
            throw new IllegalArgumentException("proposalTimeout은 양수여야 합니다.");
        }
        List<MatchingCandidate> candidates = group.candidates();
        validateCandidateShape(candidates);
        List<Long> poolIds = candidates.stream().map(MatchingCandidate::poolId).sorted().toList();
        List<MatchPool> pools = poolRepository.findAllByIdsForUpdate(poolIds);
        validateLockedPools(pools, candidates, lockToken, now);

        OffsetDateTime expiresAt = now.plus(proposalTimeout);
        MatchAttempt attempt = attemptRepository.saveAndFlush(MatchAttempt.initial(
                candidates.get(0).festivalId(),
                candidates.size(),
                group.score(),
                now,
                expiresAt,
                createdBy
        ));
        for (MatchingCandidate candidate : candidates) {
            MemberScoreBreakdown breakdown = memberBreakdown(candidate, candidates);
            memberRepository.save(MatchAttemptMember.proposed(
                    attempt.getId(), candidate.memberId(), candidate.poolId(), breakdown, now));
            proposalRepository.save(MatchProposal.initial(attempt.getId(), candidate.memberId(), now, expiresAt));
        }
        pools.forEach(pool -> pool.propose(now));
        memberRepository.flush();
        proposalRepository.flush();
        poolRepository.flush();
        eventPublisher.publishEvent(new MatchingStateChangedEvent(
                candidates.stream().map(MatchingCandidate::memberId).toList(),
                "MATCH_PROPOSED",
                now
        ));
        return new MatchProposalCreationResult(attempt.getId(), poolIds);
    }

    private void validateCandidateShape(List<MatchingCandidate> candidates) {
        if (candidates.size() < 2 || candidates.size() > 4) fail("그룹 인원은 2~4명이어야 합니다.");
        long festivalId = candidates.get(0).festivalId();
        // 조합 단계와 같은 규칙이어야 한다. 희망보다 큰 그룹은 불가, 작은 그룹은 최소 2인 동의자만.
        if (!MatchGroupComposer.acceptsGroupSize(candidates, candidates.size())) {
            fail("그룹 인원을 받아들이지 않는 회원이 포함되었습니다.");
        }
        if (candidates.stream().anyMatch(c -> c.festivalId() != festivalId)) fail("축제가 서로 다릅니다.");
        if (new HashSet<>(candidates.stream().map(MatchingCandidate::poolId).toList()).size() != candidates.size())
            fail("poolId가 중복되었습니다.");
        if (new HashSet<>(candidates.stream().map(MatchingCandidate::memberId).toList()).size() != candidates.size())
            fail("memberId가 중복되었습니다.");
    }

    private void validateLockedPools(List<MatchPool> pools, List<MatchingCandidate> candidates,
                                     String lockToken, OffsetDateTime now) {
        if (pools.size() != candidates.size()) fail("요청한 pool 수와 잠금 조회 수가 다릅니다.");
        Map<Long, MatchingCandidate> byPool = candidates.stream()
                .collect(Collectors.toMap(MatchingCandidate::poolId, Function.identity()));
        for (MatchPool pool : pools) {
            MatchingCandidate candidate = byPool.get(pool.getId());
            if (candidate == null || pool.getMemberId() != candidate.memberId()
                    || pool.getCheckinId() != candidate.checkinId()
                    || pool.getFestivalId() != candidate.festivalId()
                    || pool.getPreferredGroupSize() != candidate.preferredGroupSize()) fail("pool snapshot이 변경되었습니다.");
            if (!MatchPool.STATUS_LOCKED.equals(pool.getStatus())) fail("LOCKED 상태가 아닌 pool이 포함되었습니다.");
            if (!lockToken.equals(pool.getLockToken())) fail("lock_token 소유권이 일치하지 않습니다.");
            if (pool.getLockedAt() == null) fail("locked_at이 없는 LOCKED pool입니다.");
            if (!pool.getSearchExpiresAt().isAfter(now)) fail("검색 시간이 만료된 pool입니다.");
        }
        List<Long> poolIds = pools.stream().map(MatchPool::getId).toList();
        List<Long> memberIds = pools.stream().map(MatchPool::getMemberId).toList();
        if (countValidCheckins(poolIds, now) != pools.size()) fail("유효하지 않은 check-in이 포함되었습니다.");
        // DemoMatchingScope를 그룹 단위로 적용한다. 모두 체험 계정이거나 모두 일반 회원이어야 한다.
        int demoMembers = countDemoMembers(memberIds);
        if (demoMembers > 0 && demoMembers < memberIds.size()) fail("체험 계정과 일반 회원이 함께 포함되었습니다.");
        if (demoMembers > 0 && !demoPartnersValid(pools)) fail("가상 참가자가 자기 체험자 없이 포함되었습니다.");
        if (countActiveCooldowns(memberIds, now) > 0) fail("active cooldown 회원이 포함되었습니다.");
        memberPairLocks.lockAllMembers(memberIds);
        if (countBlocks(memberIds) > 0) fail("차단 관계 회원이 포함되었습니다.");
        if (opponentExclusions.existsAnyLocked(pools)) fail("현재 check-in에서 제외된 상대가 포함되었습니다.");
    }

    private int countValidCheckins(List<Long> poolIds, OffsetDateTime now) {
        return queryCount("SELECT count(*) FROM match_pools p JOIN festival_checkins c ON c.id=p.checkin_id "
                + "WHERE p.id IN (" + placeholders(poolIds.size()) + ") AND c.member_id=p.member_id "
                + "AND c.festival_id=p.festival_id AND c.status='ACTIVE' "
                + "AND LEAST(c.expires_at, c.checked_in_at + INTERVAL '1 hour')>?", poolIds, now);
    }
    /** 조합 단계와 같은 가상 참가자 규칙(DemoMatchingScope)을 그룹 전체에 다시 적용한다. */
    private boolean demoPartnersValid(List<MatchPool> pools) {
        List<Long> poolIds = pools.stream().map(MatchPool::getId).toList();
        Map<Long, Long> hosts = new HashMap<>();
        jdbcTemplate.query("SELECT id, demo_host_member_id FROM match_pools WHERE demo_host_member_id IS NOT NULL "
                        + "AND id IN (" + placeholders(poolIds.size()) + ")",
                (RowCallbackHandler) rs -> hosts.put(rs.getLong(1), rs.getLong(2)), poolIds.toArray());
        for (int left = 0; left < pools.size(); left++) {
            for (int right = left + 1; right < pools.size(); right++) {
                MatchPool l = pools.get(left);
                MatchPool r = pools.get(right);
                if (!DemoMatchingScope.partnersCompatible(
                        l.getMemberId(), hosts.get(l.getId()), r.getMemberId(), hosts.get(r.getId()))) return false;
            }
        }
        List<Long> groupHosts = new ArrayList<>();
        pools.forEach(pool -> groupHosts.add(hosts.get(pool.getId())));
        return DemoMatchingScope.hasRealParticipant(groupHosts);
    }
    private int countDemoMembers(List<Long> memberIds) {
        return queryCount("SELECT count(*) FROM members WHERE demo_kind IS NOT NULL AND id IN ("
                + placeholders(memberIds.size()) + ")", memberIds);
    }
    /** 가상 참가자는 쿨타임을 받지 않는다(docs/33 5.2). 신청 단계와 같은 면제를 여기서도 적용한다. */
    private int countActiveCooldowns(List<Long> memberIds, OffsetDateTime now) {
        List<Object> args = new ArrayList<>(memberIds); args.add(now); args.add(now);
        return queryCount("SELECT count(*) FROM match_cooldowns WHERE member_id IN (" + placeholders(memberIds.size())
                + ") AND member_id NOT IN (SELECT id FROM members WHERE demo_kind = 'VIRTUAL')"
                + " AND status='ACTIVE' AND starts_at<=? AND expires_at>?", args);
    }
    private int countBlocks(List<Long> memberIds) {
        List<Object> args = new ArrayList<>(memberIds); args.addAll(memberIds);
        return queryCount("SELECT count(*) FROM user_blocks WHERE blocker_member_id IN (" + placeholders(memberIds.size())
                + ") AND blocked_member_id IN (" + placeholders(memberIds.size()) + ")", args);
    }
    private int queryCount(String sql, List<?> values, Object... tail) {
        List<Object> args = new ArrayList<>(values); args.addAll(List.of(tail));
        Integer count = jdbcTemplate.queryForObject(sql, Integer.class, args.toArray());
        return count == null ? 0 : count;
    }
    private String placeholders(int size) { return String.join(",", java.util.Collections.nCopies(size, "?")); }
    /**
     * 대상 회원이 낀 모든 pair를 집계해 회원 점수와 분해값을 만든다.
     *
     * <p>{@code total}은 분해 저장 도입 전과 같은 "pair 총점 평균"이므로 저장되는 {@code member_score}
     * 값은 달라지지 않는다. 분해값 정의는 {@link MemberScoreBreakdown} 참고.
     */
    private MemberScoreBreakdown memberBreakdown(MatchingCandidate target, List<MatchingCandidate> candidates) {
        List<PairScore> pairScores = new ArrayList<>();
        for (MatchingCandidate other : candidates) if (other.poolId() != target.poolId()) {
            pairScores.add(pairScorer.scoreDetailed(
                    target.travelStyles(), other.travelStyles(),
                    target.preferenceEmbedding(), other.preferenceEmbedding()));
        }
        return MemberScoreBreakdown.of(pairScores);
    }
    private void fail(String message) { throw new MatchProposalCreationException(message); }
}
