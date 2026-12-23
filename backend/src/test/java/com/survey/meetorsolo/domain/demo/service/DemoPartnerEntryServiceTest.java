package com.survey.meetorsolo.domain.demo.service;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

import com.survey.meetorsolo.domain.demo.config.DemoProperties;
import com.survey.meetorsolo.domain.matching.event.MatchPoolEnteredEvent;
import com.survey.meetorsolo.domain.matching.service.MatchPoolEntryService;
import java.time.Clock;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

/** 체험하기가 꺼지면 가상 참가자도 함께 멈춘다(docs/33 5.5). */
class DemoPartnerEntryServiceTest {

    private final MatchPoolEntryService entryService = mock(MatchPoolEntryService.class);
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);

    @Test
    void 체험하기가_꺼져_있으면_체험자_신청에도_반응하지_않는다() {
        service(false).onPoolEntered(new MatchPoolEnteredEvent(1L, 10L, 100L, 3, true, true));

        verifyNoInteractions(entryService, jdbc);
    }

    @Test
    void 일반_회원의_신청에는_반응하지_않는다() {
        service(true).onPoolEntered(new MatchPoolEnteredEvent(1L, 10L, 100L, 3, true, false));

        verifyNoInteractions(entryService, jdbc);
    }

    private DemoPartnerEntryService service(boolean enabled) {
        return new DemoPartnerEntryService(new DemoProperties(enabled, Duration.ofHours(24), 10, 300),
                entryService, jdbc, Clock.systemUTC(), new DemoGroupSizePicker());
    }
}
