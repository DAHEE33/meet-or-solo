package com.survey.meetorsolo.domain.demo.config;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 심사용 체험 계정 설정(docs/33 5.1).
 *
 * <p>{@code enabled}가 꺼져 있으면 체험 API가 모두 거절된다. 누구나 누를 수 있는 버튼이므로
 * 심사 기간에만 켠다.
 *
 * <p>IP 한도는 보조 장치다. IP는 {@code X-Forwarded-For}로 읽어 클라이언트가 꾸밀 수 있다.
 * 남용을 실제로 막는 값은 동시에 살아 있을 수 있는 계정 수 상한({@code activeAccountCap})이다.
 */
@ConfigurationProperties(prefix = "app.demo")
public record DemoProperties(
        boolean enabled,
        Duration accountTtl,
        int createLimitPerIpPerHour,
        int activeAccountCap
) {

    public DemoProperties {
        if (accountTtl == null || accountTtl.isZero() || accountTtl.isNegative()) {
            throw new IllegalArgumentException("체험 계정 유효 시간은 0보다 커야 합니다.");
        }
        if (createLimitPerIpPerHour <= 0) {
            throw new IllegalArgumentException("IP당 체험 계정 발급 한도는 0보다 커야 합니다.");
        }
        if (activeAccountCap <= 0) {
            throw new IllegalArgumentException("체험 계정 동시 상한은 0보다 커야 합니다.");
        }
    }
}
