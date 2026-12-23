package com.survey.meetorsolo.domain.matching.service;

/**
 * 체험 계정과 일반 회원을 매칭에서 나누는 규칙(docs/33 5.2).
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
}
