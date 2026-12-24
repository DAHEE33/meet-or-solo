package com.survey.meetorsolo.domain.matching.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;

/** 가상 참가자를 자기 체험자에게만 묶는 규칙(docs/33 5.5). 조합과 제안 생성이 함께 쓴다. */
class DemoMatchingScopeTest {

    private static final long VISITOR = 1L;
    private static final long OTHER_VISITOR = 2L;
    private static final long PARTNER = 10L;
    private static final long OTHER_PARTNER = 11L;

    @Test
    void 가상_참가자는_자기_체험자와_묶인다() {
        assertThat(DemoMatchingScope.partnersCompatible(PARTNER, VISITOR, VISITOR, null)).isTrue();
        assertThat(DemoMatchingScope.partnersCompatible(VISITOR, null, PARTNER, VISITOR)).isTrue();
    }

    @Test
    void 가상_참가자는_다른_체험자와_묶이지_않는다() {
        assertThat(DemoMatchingScope.partnersCompatible(PARTNER, VISITOR, OTHER_VISITOR, null)).isFalse();
        assertThat(DemoMatchingScope.partnersCompatible(OTHER_VISITOR, null, PARTNER, VISITOR)).isFalse();
    }

    @Test
    void 같은_체험자의_가상_참가자끼리는_묶이고_다른_체험자의_가상_참가자와는_묶이지_않는다() {
        assertThat(DemoMatchingScope.partnersCompatible(PARTNER, VISITOR, OTHER_PARTNER, VISITOR)).isTrue();
        assertThat(DemoMatchingScope.partnersCompatible(PARTNER, VISITOR, OTHER_PARTNER, OTHER_VISITOR)).isFalse();
    }

    @Test
    void 가상_참가자가_아닌_두_후보는_이_규칙의_대상이_아니다() {
        assertThat(DemoMatchingScope.partnersCompatible(VISITOR, null, OTHER_VISITOR, null)).isTrue();
    }

    @Test
    void 가상_참가자만_있는_그룹은_사람이_없는_그룹이다() {
        assertThat(DemoMatchingScope.hasRealParticipant(List.of(VISITOR, VISITOR))).isFalse();
        assertThat(DemoMatchingScope.hasRealParticipant(Arrays.asList(null, VISITOR, VISITOR))).isTrue();
    }
}
