package com.survey.meetorsolo.domain.demo.scheduler;

import com.survey.meetorsolo.domain.demo.service.DemoExpiryCleanupService;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * 만료된 체험자의 남은 매칭 상태를 주기적으로 닫는다.
 *
 * <p>체험하기가 켜져 있을 때만 돈다. 정리는 멱등하다 — 이미 닫힌 상태는 조회 조건에서 빠진다.
 */
@Component
@ConditionalOnProperty(name = "app.demo.enabled", havingValue = "true")
public class DemoExpiryCleanupScheduler {

    private final DemoExpiryCleanupService cleanupService;

    public DemoExpiryCleanupScheduler(DemoExpiryCleanupService cleanupService) {
        this.cleanupService = cleanupService;
    }

    @Scheduled(fixedDelayString = "${app.demo.cleanup-fixed-delay:300000}")
    public void closeExpired() {
        cleanupService.closeExpired(100);
    }
}
