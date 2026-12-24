package com.survey.meetorsolo.domain.matching.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.survey.meetorsolo.domain.matching.dto.MatchCancellationReason;
import com.survey.meetorsolo.domain.matching.entity.MatchGroup;
import com.survey.meetorsolo.domain.festival.entity.FestivalMeetingPoint;
import com.survey.meetorsolo.domain.matching.entity.MatchGroupMember;
import com.survey.meetorsolo.domain.matching.repository.MatchEventRepository;
import com.survey.meetorsolo.domain.matching.repository.MatchGroupMemberRepository;
import com.survey.meetorsolo.domain.matching.repository.MatchGroupRepository;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;

class MatchCancellationServiceTest {
    private static final OffsetDateTime CONFIRMED =
            OffsetDateTime.parse("2026-07-31T12:00:00+09:00");
    private final MatchGroupRepository groups = mock(MatchGroupRepository.class);
    private final MatchGroupMemberRepository groupMembers =
            mock(MatchGroupMemberRepository.class);
    private final MatchEventRepository events = mock(MatchEventRepository.class);
    private final MatchRoomPenaltyService penalties = mock(MatchRoomPenaltyService.class);
    private final ApplicationEventPublisher publisher = mock(ApplicationEventPublisher.class);

    @Test
    void 확정_정확히_3분_취소는_무패널티이고_동의한_두명_group을_유지한다() {
        MatchGroup group = group();
        MatchGroupMember actor = member(101, 1, true);
        MatchGroupMember second = member(102, 2, true);
        MatchGroupMember third = member(103, 3, true);
        when(groups.findActiveByMemberIdForUpdate(1)).thenReturn(List.of(group));
        when(groupMembers.findAllByGroupIdForUpdate(10))
                .thenReturn(List.of(actor, second, third));

        MatchCancellationService service = service(CONFIRMED.plusMinutes(3));
        var result = service.cancel(1, MatchCancellationReason.SCHEDULE_CHANGED);

        assertThat(result.groupContinues()).isTrue();
        assertThat(result.currentMemberCount()).isEqualTo(2);
        assertThat(actor.getStatus()).isEqualTo("CANCELLED");
        verify(penalties, never()).applyCancellation(
                org.mockito.ArgumentMatchers.anyLong(),
                org.mockito.ArgumentMatchers.anyLong(),
                org.mockito.ArgumentMatchers.anyLong(),
                org.mockito.ArgumentMatchers.any());
    }

    @Test
    void 확정_3분_이후_취소는_penalty를_적용한다() {
        MatchGroup group = group();
        MatchGroupMember actor = member(101, 1, true);
        MatchGroupMember second = member(102, 2, true);
        MatchGroupMember third = member(103, 3, true);
        when(groups.findActiveByMemberIdForUpdate(1)).thenReturn(List.of(group));
        when(groupMembers.findAllByGroupIdForUpdate(10))
                .thenReturn(List.of(actor, second, third));

        OffsetDateTime now = CONFIRMED.plusMinutes(3).plusNanos(1);
        service(now).cancel(1, MatchCancellationReason.OTHER);

        verify(penalties).applyCancellation(10, 20, 1, now);
    }

    /**
     * 다른 사람들은 이미 만났지만 나는 아직 오지 않았다. 먼저 나가기는 도착한 사람만 쓸 수 있으므로
     * 참여 취소마저 막으면 마감까지 묶여 있다가 노쇼가 된다.
     */
    @Test
    void 도착하지_않은_사람은_다른_사람들이_만난_뒤에도_참여를_취소하고_방은_유지된다() {
        MatchGroup group = group();
        MatchGroupMember actor = member(101, 1, false);
        MatchGroupMember second = member(102, 2, false);
        MatchGroupMember third = member(103, 3, false);
        second.arrive(CONFIRMED.plusMinutes(1), 10);
        third.arrive(CONFIRMED.plusMinutes(1), 10);
        when(groups.findActiveByMemberIdForUpdate(1)).thenReturn(List.of(group));
        when(groupMembers.findAllByGroupIdForUpdate(10))
                .thenReturn(List.of(actor, second, third));

        OffsetDateTime now = CONFIRMED.plusMinutes(5);
        var result = service(now).cancel(1, MatchCancellationReason.SCHEDULE_CHANGED);

        assertThat(actor.getStatus()).isEqualTo("CANCELLED");
        assertThat(result.groupContinues()).as("이미 만난 두 사람의 방은 그대로").isTrue();
        verify(penalties).applyCancellation(10, 20, 1, now);
    }

    @Test
    void 도착해서_만남이_성립한_사람은_참여_취소가_아니라_먼저_나가기를_쓴다() {
        MatchGroup group = group();
        MatchGroupMember actor = member(101, 1, true);
        MatchGroupMember second = member(102, 2, true);
        actor.arrive(CONFIRMED.plusMinutes(1), 10);
        second.arrive(CONFIRMED.plusMinutes(1), 10);
        when(groups.findActiveByMemberIdForUpdate(1)).thenReturn(List.of(group));
        when(groupMembers.findAllByGroupIdForUpdate(10)).thenReturn(List.of(actor, second));

        org.assertj.core.api.Assertions.assertThatThrownBy(
                        () -> service(CONFIRMED.plusMinutes(5)).cancel(1, MatchCancellationReason.OTHER))
                .hasMessageContaining("먼저 나가기");
        assertThat(actor.getStatus()).isEqualTo("ARRIVED");
    }

    private MatchCancellationService service(OffsetDateTime now) {
        return new MatchCancellationService(
                Clock.fixed(now.toInstant(), ZoneId.of("Asia/Seoul")),
                groups, groupMembers, events, penalties,
                new MatchGroupContinuationPolicy(), publisher);
    }

    private MatchGroup group() {
        MatchGroup group = MatchGroup.confirmed(20, 30, 3, meetingPoint(), CONFIRMED);
        ReflectionTestUtils.setField(group, "id", 10L);
        return group;
    }

    private FestivalMeetingPoint meetingPoint() {
        return FestivalMeetingPoint.inactive(30, "test-place", "테스트 장소", "강원 테스트로 1",
                new java.math.BigDecimal("128.1"), new java.math.BigDecimal("37.1"), 1);
    }

    private MatchGroupMember member(long id, long memberId, boolean allowMinimumTwo) {
        MatchGroupMember member = MatchGroupMember.joined(
                10, memberId, allowMinimumTwo, CONFIRMED);
        ReflectionTestUtils.setField(member, "id", id);
        return member;
    }
}
