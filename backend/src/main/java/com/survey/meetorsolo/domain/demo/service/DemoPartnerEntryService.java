package com.survey.meetorsolo.domain.demo.service;

import com.survey.meetorsolo.domain.checkin.CheckinValidityPolicy;
import com.survey.meetorsolo.domain.demo.config.DemoProperties;
import com.survey.meetorsolo.domain.matching.dto.MatchPoolEntryRequest;
import com.survey.meetorsolo.domain.matching.event.MatchPoolEnteredEvent;
import com.survey.meetorsolo.domain.matching.service.MatchPoolEntryService;
import com.survey.meetorsolo.global.error.ErrorCode;
import com.survey.meetorsolo.global.exception.BusinessException;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 체험자가 매칭을 신청하면 가상 참가자를 (희망 인원 − 1)명 함께 넣는다(docs/33 5.5).
 *
 * <p>체험자의 신청과 <b>같은 트랜잭션</b>에서 돈다. 가상 참가자가 모자라면 체험자의 신청까지
 * 되돌리고 "잠시 후 다시" 안내를 보낸다. 혼자 60초를 기다리다 끝나는 것보다 낫다.
 *
 * <p>가상 참가자는 실제 매칭 엔진을 그대로 탄다. 같은 축제에 새로 체크인하고 일반 신청 경로
 * ({@link MatchPoolEntryService})로 들어간다. 체크인을 매번 새로 하는 이유는 거절 제외
 * ({@code match_opponent_exclusions})가 체크인 단위라서다. 같은 체크인을 계속 쓰면 체험자가 한 번
 * 거절한 뒤 다시 신청했을 때 매칭되지 않는다.
 *
 * <p>가상 참가자 pool에는 체험자를 {@code demo_host_member_id}로 남긴다. 조합·생성 단계가 이 값으로
 * 가상 참가자를 자기 체험자에게만 묶는다.
 *
 * <p>모일 인원은 {@link DemoGroupSizePicker}가 정한다. 체험자가 "인원이 적어도 진행"을 켰으면 2명부터
 * 희망 인원 중 하나다. 가상 참가자는 <b>그 인원을 희망 인원으로</b> 들어간다. 체험자는 자기 희망 이하이고
 * 적은 인원에 동의했으므로 그 크기의 그룹에 들어갈 수 있다.
 *
 * <p>가상 참가자의 2명 진행 동의({@code allowMinimumTwo})는 끈다. 체험자가 거절·이탈했을 때 남은 가상
 * 참가자끼리 "지금 인원으로 진행"이 되면 사람 없는 방이 생긴다. 가상 참가자는 늘 정해진 인원에
 * 딱 맞게 들어가므로 동의가 없어도 매칭에는 영향이 없다.
 */
@Service
public class DemoPartnerEntryService {

    /**
     * 지금 비어 있는 가상 참가자. 진행 중인 pool도, 진행 중인 상태방도 없어야 한다. 두 체험자가 동시에
     * 신청해도 같은 가상 참가자를 고르지 않도록 행을 잠그고, 잠긴 행은 건너뛴다.
     */
    private static final String FREE_VIRTUALS = """
            SELECT m.id FROM members m
            WHERE m.demo_kind = 'VIRTUAL'
              AND m.status = 'ACTIVE'
              AND NOT EXISTS (
                  SELECT 1 FROM match_pools p
                  WHERE p.member_id = m.id AND p.status IN ('WAITING', 'LOCKED', 'PROPOSED'))
              AND NOT EXISTS (
                  SELECT 1 FROM match_group_members gm
                  JOIN match_groups g ON g.id = gm.group_id
                  WHERE gm.member_id = m.id
                    AND gm.status IN ('JOINED', 'ARRIVAL_TIME_SELECTED', 'ARRIVED')
                    AND g.status IN ('CONFIRMED', 'IN_PROGRESS'))
            ORDER BY random()
            LIMIT ?
            FOR UPDATE OF m SKIP LOCKED
            """;

    private final DemoProperties properties;
    private final MatchPoolEntryService entryService;
    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final DemoGroupSizePicker groupSizes;

    public DemoPartnerEntryService(DemoProperties properties, MatchPoolEntryService entryService,
            JdbcTemplate jdbc, Clock clock, DemoGroupSizePicker groupSizes) {
        this.properties = properties;
        this.entryService = entryService;
        this.jdbc = jdbc;
        this.clock = clock;
        this.groupSizes = groupSizes;
    }

    @EventListener
    @Transactional(propagation = Propagation.MANDATORY)
    public void onPoolEntered(MatchPoolEnteredEvent event) {
        if (!properties.enabled() || !event.demoVisitor()) {
            return;
        }
        OffsetDateTime now = OffsetDateTime.now(clock);
        // 앞선 신청에서 남은 가상 참가자는 놓아 준다. 거절 직후 다시 신청하면 예전 가상 참가자가
        // 아직 대기 중일 수 있는데, 같은 체험자에게 묶여 있어 새 가상 참가자와 섞일 수 있다.
        releaseWaitingPartners(event.memberId(), now);

        int groupSize = groupSizes.pick(event.preferredGroupSize(), event.allowMinimumTwo());
        int needed = groupSize - 1;
        List<Long> partners = jdbc.queryForList(FREE_VIRTUALS, Long.class, needed);
        if (partners.size() < needed) {
            throw new BusinessException(ErrorCode.DEMO_PARTNERS_BUSY);
        }
        for (long partnerId : partners) {
            checkIn(partnerId, event.festivalId(), now);
            long poolId = entryService.enter(partnerId, new MatchPoolEntryRequest(
                    event.festivalId(), groupSize, false, List.of())).poolId();
            jdbc.update("UPDATE match_pools SET demo_host_member_id = ? WHERE id = ?", event.memberId(), poolId);
        }
    }

    /** 체험자의 대기 중인 가상 참가자를 놓아 준다. 상태 초기화와 정리 작업도 쓴다. */
    @Transactional(propagation = Propagation.MANDATORY)
    public int releaseWaitingPartners(long visitorId, OffsetDateTime now) {
        return jdbc.update("""
                UPDATE match_pools SET status = 'CANCELLED', updated_at = ?
                WHERE demo_host_member_id = ? AND status = 'WAITING'
                """, now, visitorId);
    }

    /** 기존 체크인을 닫고 같은 축제에 새로 체크인한다. 가상 참가자는 거리 검증 없이 0m다. */
    private void checkIn(long partnerId, long festivalId, OffsetDateTime now) {
        jdbc.update("""
                UPDATE festival_checkins SET status = 'CANCELLED', updated_at = ?
                WHERE member_id = ? AND status = 'ACTIVE'
                """, now, partnerId);
        jdbc.update("""
                INSERT INTO festival_checkins
                    (member_id, festival_id, distance_meters, status, checked_in_at, expires_at, created_at, updated_at)
                VALUES (?, ?, 0, 'ACTIVE', ?, ?, ?, ?)
                """, partnerId, festivalId, now,
                now.plus(CheckinValidityPolicy.VALIDITY), now, now);
    }
}
