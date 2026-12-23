package com.survey.meetorsolo.domain.demo.service;

import java.security.SecureRandom;
import java.util.random.RandomGenerator;
import org.springframework.stereotype.Component;

/**
 * 체험 매칭에서 실제로 모일 인원을 정한다(docs/33 5.5, 2026-12-23 결정).
 *
 * <p>"인원이 적어도 진행"을 켰으면 2명부터 희망 인원까지 같은 확률로 고른다. 늘 희망 인원을 꽉
 * 채우면 최소 인원 기능이 체험에서 드러나지 않는다. 끄면 항상 희망 인원이다. "못 찾았어요"는
 * 고르지 않는다. 처음 누른 심사위원이 실패를 만나면 고장으로 오해할 수 있다.
 */
@Component
public class DemoGroupSizePicker {

    private static final int MINIMUM_GROUP_SIZE = 2;

    private final RandomGenerator random;

    public DemoGroupSizePicker() {
        this(new SecureRandom());
    }

    DemoGroupSizePicker(RandomGenerator random) {
        this.random = random;
    }

    public int pick(int preferredGroupSize, boolean allowMinimumTwo) {
        if (!allowMinimumTwo || preferredGroupSize <= MINIMUM_GROUP_SIZE) {
            return preferredGroupSize;
        }
        return random.nextInt(MINIMUM_GROUP_SIZE, preferredGroupSize + 1);
    }
}
