package com.survey.meetorsolo.domain.demo.scheduler;

import com.survey.meetorsolo.domain.demo.service.DemoPartnerAutomationService;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * 가상 참가자의 수락·도착·정리를 짧은 주기로 돌린다(docs/33 5.5).
 *
 * <p>체험하기가 켜져 있을 때만 돈다. 매칭 tick(2초)과 같은 주기라 제안을 받은 뒤 2초 안에 수락한다.
 *
 * <p>{@code app.demo.partner-scheduler.enabled}로 따로 끌 수 있다. 통합 테스트는 이것을 끄고 동작을
 * 직접 부른다. 켜 두면 테스트 정리(TRUNCATE)와 교착되고 결과가 실행마다 달라진다.
 */
@Component
@ConditionalOnProperty(name = {"app.demo.enabled", "app.demo.partner-scheduler.enabled"}, havingValue = "true")
public class DemoPartnerScheduler {

    private final DemoPartnerAutomationService automation;

    public DemoPartnerScheduler(DemoPartnerAutomationService automation) {
        this.automation = automation;
    }

    @Scheduled(fixedDelayString = "${app.demo.partner-fixed-delay:2000}")
    public void run() {
        automation.runOnce();
    }
}
