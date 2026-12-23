package com.survey.meetorsolo.domain.demo.scheduler;

import com.survey.meetorsolo.domain.demo.service.DemoPartnerAutomationService;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * 가상 참가자의 수락·도착·정리를 짧은 주기로 돌린다(docs/33 5.5).
 *
 * <p>체험하기가 켜져 있을 때만 돈다. 매칭 tick(2초)과 같은 주기라 제안을 받은 뒤 2초 안에 수락한다.
 */
@Component
@ConditionalOnProperty(name = "app.demo.enabled", havingValue = "true")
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
