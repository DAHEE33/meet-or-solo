package com.survey.meetorsolo.domain.matching.event;

/**
 * 매칭풀 신청이 저장된 직후, <b>같은 트랜잭션 안에서</b> 동기로 발행된다.
 *
 * <p>조합을 시작하는 신호가 아니다. 조합은 scheduler tick에서만 한다. 지금은 체험자의 신청에
 * 맞춰 가상 참가자를 함께 넣는 데만 쓴다(docs/33 5.5). 리스너가 실패하면 신청도 함께 되돌아간다.
 */
public record MatchPoolEnteredEvent(
        long memberId,
        long poolId,
        long festivalId,
        int preferredGroupSize,
        boolean allowMinimumTwo,
        boolean demoVisitor
) {
}
