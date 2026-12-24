package com.survey.meetorsolo.domain.matching.service;

import java.util.Collection;
import java.util.Objects;

/**
 * 체험 계정과 일반 회원을 매칭에서 나누는 규칙(docs/33 5.2, 5.5).
 *
 * <p>조합({@code MatchingOrchestrationService})과 제안 생성({@code MatchProposalCreationService})이
 * 같은 규칙을 쓴다. 두 단계의 규칙이 어긋나면 조합은 되는데 생성이 매번 거절되는 결함이 생긴다.
 *
 * <p>로그인 화면의 [체험하기]는 누구나 누를 수 있다. 체험 계정이 일반 회원과 섞이면 현장에
 * 가지 않고 실제 축제 매칭에 들어가 실제 사용자와 만날 수 있다.
 */
public final class DemoMatchingScope {

    private DemoMatchingScope() {
    }

    public static boolean compatible(boolean leftDemo, boolean rightDemo) {
        return leftDemo == rightDemo;
    }

    /**
     * 가상 참가자는 자기를 부른 체험자(host), 그리고 같은 체험자를 위해 들어온 가상 참가자하고만
     * 묶인다. 체험자가 둘 동시에 신청해도 서로의 가상 참가자를 가져가지 않는다.
     *
     * @param leftHost 왼쪽 후보가 가상 참가자이면 그 체험자 id, 아니면 {@code null}
     */
    public static boolean partnersCompatible(long leftMemberId, Long leftHost, long rightMemberId, Long rightHost) {
        if (leftHost == null && rightHost == null) return true;
        if (leftHost != null && rightHost != null) return leftHost.equals(rightHost);
        return leftHost != null ? leftHost == rightMemberId : rightHost == leftMemberId;
    }

    /** 가상 참가자끼리만 묶인 그룹은 만들지 않는다. 사람 없이 수락·도착만 반복하게 된다. */
    public static boolean hasRealParticipant(Collection<Long> hosts) {
        return hosts.stream().anyMatch(Objects::isNull);
    }
}
