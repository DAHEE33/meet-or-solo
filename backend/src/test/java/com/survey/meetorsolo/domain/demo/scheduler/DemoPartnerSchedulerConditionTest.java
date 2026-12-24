package com.survey.meetorsolo.domain.demo.scheduler;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import com.survey.meetorsolo.domain.demo.service.DemoPartnerAutomationService;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

/**
 * 가상 참가자 스케줄러는 체험하기와 자기 스위치가 모두 켜져야 뜬다. 자기 스위치는 application.yml이
 * 기본 true로 준다. 꺼지면 체험자가 제안을 받아도 가상 참가자가 수락하지 않는다.
 */
class DemoPartnerSchedulerConditionTest {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withBean(DemoPartnerAutomationService.class, () -> mock(DemoPartnerAutomationService.class))
            .withUserConfiguration(DemoPartnerScheduler.class);

    @Test
    void 체험하기와_스케줄러가_켜져_있으면_뜬다() {
        runner.withPropertyValues("app.demo.enabled=true", "app.demo.partner-scheduler.enabled=true")
                .run(context -> assertThat(context).hasSingleBean(DemoPartnerScheduler.class));
    }

    @Test
    void 체험하기가_꺼져_있으면_뜨지_않는다() {
        runner.withPropertyValues("app.demo.enabled=false", "app.demo.partner-scheduler.enabled=true")
                .run(context -> assertThat(context).doesNotHaveBean(DemoPartnerScheduler.class));
    }

    @Test
    void 테스트용으로_스케줄러만_끌_수_있다() {
        runner.withPropertyValues("app.demo.enabled=true", "app.demo.partner-scheduler.enabled=false")
                .run(context -> assertThat(context).doesNotHaveBean(DemoPartnerScheduler.class));
    }
}
