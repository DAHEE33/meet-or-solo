package com.survey.meetorsolo.domain.demo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

import com.survey.meetorsolo.domain.auth.service.AuthService;
import com.survey.meetorsolo.domain.demo.config.DemoProperties;
import com.survey.meetorsolo.domain.demo.service.DemoAccountService;
import com.survey.meetorsolo.domain.demo.service.DemoMatchingStateCleaner;
import com.survey.meetorsolo.domain.member.repository.MemberRepository;
import com.survey.meetorsolo.global.error.ErrorCode;
import com.survey.meetorsolo.global.exception.BusinessException;
import java.time.Clock;
import java.time.Duration;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

/** {@code DEMO_LOGIN_ENABLED=false}면 체험 API가 아무것도 하지 않고 거절된다(docs/33 5.6). */
class DemoAccountServiceTest {

    private static final String DEVICE = "0f8fad5b-d9cb-469f-a165-70867728950e";

    private final MemberRepository members = mock(MemberRepository.class);
    private final AuthService authService = mock(AuthService.class);
    private final DemoMatchingStateCleaner cleaner = mock(DemoMatchingStateCleaner.class);
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);

    @Test
    void 꺼져_있으면_입장과_상태_초기화가_모두_거절되고_아무것도_만들지_않는다() {
        DemoAccountService service = service(false);

        assertThat(service.enabled()).isFalse();
        assertError(() -> service.login(DEVICE, "203.0.113.7"), ErrorCode.DEMO_LOGIN_DISABLED);
        assertError(() -> service.reset(1L, "203.0.113.7"), ErrorCode.DEMO_LOGIN_DISABLED);
        verifyNoInteractions(members, authService, cleaner, jdbc);
    }

    @Test
    void 기기_식별값이_없거나_형식이_다르면_거절한다() {
        DemoAccountService service = service(true);

        assertError(() -> service.login(null, "203.0.113.7"), ErrorCode.INVALID_INPUT_VALUE);
        assertError(() -> service.login("short", "203.0.113.7"), ErrorCode.INVALID_INPUT_VALUE);
        assertError(() -> service.login("x' OR '1'='1' -- padding padding", "203.0.113.7"),
                ErrorCode.INVALID_INPUT_VALUE);
        verifyNoInteractions(members, authService, cleaner, jdbc);
    }

    private DemoAccountService service(boolean enabled) {
        return new DemoAccountService(new DemoProperties(enabled, Duration.ofHours(24), 10, 300),
                members, authService, cleaner, jdbc, Clock.systemUTC());
    }

    private static void assertError(ThrowingCallable call, ErrorCode expected) {
        assertThatThrownBy(call).isInstanceOfSatisfying(BusinessException.class,
                exception -> assertThat(exception.getErrorCode()).isEqualTo(expected));
    }
}
