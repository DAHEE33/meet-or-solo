package com.survey.meetorsolo.domain.demo.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashSet;
import java.util.Random;
import java.util.Set;
import org.junit.jupiter.api.Test;

/** 체험 매칭에서 모일 인원(docs/33 5.5). */
class DemoGroupSizePickerTest {

    private final DemoGroupSizePicker picker = new DemoGroupSizePicker(new Random(7));

    @Test
    void 인원이_적어도_진행을_켜면_2명부터_희망_인원까지_모두_나온다() {
        Set<Integer> fromFour = new HashSet<>();
        Set<Integer> fromThree = new HashSet<>();
        for (int i = 0; i < 200; i++) {
            fromFour.add(picker.pick(4, true));
            fromThree.add(picker.pick(3, true));
        }

        assertThat(fromFour).containsExactlyInAnyOrder(2, 3, 4);
        assertThat(fromThree).containsExactlyInAnyOrder(2, 3);
    }

    @Test
    void 끄면_항상_희망_인원이다() {
        for (int i = 0; i < 50; i++) {
            assertThat(picker.pick(4, false)).isEqualTo(4);
            assertThat(picker.pick(3, false)).isEqualTo(3);
        }
    }

    @Test
    void 두_명_신청은_켜도_두_명이다() {
        assertThat(picker.pick(2, true)).isEqualTo(2);
    }
}
