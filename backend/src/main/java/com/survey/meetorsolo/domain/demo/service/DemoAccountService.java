package com.survey.meetorsolo.domain.demo.service;

import com.survey.meetorsolo.domain.auth.dto.AuthTokenResponse;
import com.survey.meetorsolo.domain.auth.service.AuthService;
import com.survey.meetorsolo.domain.demo.config.DemoProperties;
import com.survey.meetorsolo.domain.member.entity.Member;
import com.survey.meetorsolo.domain.member.repository.MemberRepository;
import com.survey.meetorsolo.global.error.ErrorCode;
import com.survey.meetorsolo.global.exception.BusinessException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.HexFormat;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 심사용 체험 계정 발급과 [상태 초기화하기](docs/33 5.1, 5.3).
 *
 * <p>상태 초기화는 <b>계정과 프로필을 그대로 두고 매칭에 관련된 상태만</b> 처음으로 되돌린다
 * (2026-12-23 결정). 심사위원이 프로필 입력을 다시 하지 않고 축제 체크인부터 다시 해 볼 수 있게 한다.
 */
@Service
public class DemoAccountService {

    /** 브라우저가 만든 무작위 식별값. UUID를 기대하지만 형식은 느슨하게 받는다. */
    private static final Pattern DEVICE_ID = Pattern.compile("[A-Za-z0-9-]{16,64}");
    /** 닉네임 규칙(2~12자, 한글·영문·숫자)에 맞춘다. 가입 화면에서 그대로 제출해도 통과해야 한다. */
    private static final String NICKNAME_PREFIX = "체험자";
    private static final Duration RATE_WINDOW = Duration.ofHours(1);
    /** 가입 시 기본 매너온도. V1의 {@code members.manner_temperature} 기본값과 같다. */
    private static final BigDecimal DEFAULT_MANNER_TEMPERATURE = new BigDecimal("36.50");

    private final DemoProperties properties;
    private final MemberRepository members;
    private final AuthService authService;
    private final DemoMatchingStateCleaner matchingCleaner;
    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final SecureRandom random = new SecureRandom();

    public DemoAccountService(
            DemoProperties properties,
            MemberRepository members,
            AuthService authService,
            DemoMatchingStateCleaner matchingCleaner,
            JdbcTemplate jdbc,
            Clock clock
    ) {
        this.properties = properties;
        this.members = members;
        this.authService = authService;
        this.matchingCleaner = matchingCleaner;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    public boolean enabled() {
        return properties.enabled();
    }

    /** 같은 기기의 만료 전 체험자가 있으면 그 계정으로, 없으면 새로 만들어 로그인한다. */
    @Transactional
    public AuthTokenResponse login(String deviceId, String clientIp) {
        requireEnabled();
        String validDeviceId = requireDeviceId(deviceId);
        OffsetDateTime now = OffsetDateTime.now(clock);
        Member member = members.findLiveDemoVisitorByDeviceForUpdate(validDeviceId, now)
                .map(existing -> {
                    existing.markLoggedIn();
                    return existing;
                })
                .orElseGet(() -> issue(validDeviceId, clientIp, now));
        return authService.issueSession(member);
    }

    /**
     * [상태 초기화하기]. 같은 계정으로 매칭·상태방·체크인을 처음 상태로 되돌린다.
     *
     * <ul>
     *   <li>진행 중인 매칭·제안·상태방과 체크인을 패널티 없이 닫는다. 함께 묶인 가상 참가자도 풀려나
     *       다음 신청에 쓰인다.</li>
     *   <li>체험자도 일반 회원과 똑같이 받는 제한을 되돌린다. 쿨타임 해제, 상대 제외·패널티 기록 삭제,
     *       패널티 점수 0, 만남 완료 잠금 해제({@code demo_reset_at}).</li>
     *   <li>매너온도를 기본값으로 되돌린다.</li>
     * </ul>
     *
     * <p>닉네임·여행 스타일 같은 프로필, 로그인 세션, 남은 체험 시간은 그대로다.
     */
    @Transactional
    public DemoResetResult reset(long memberId) {
        requireEnabled();
        OffsetDateTime now = OffsetDateTime.now(clock);
        Member current = members.findByIdForUpdate(memberId)
                .orElseThrow(() -> new BusinessException(ErrorCode.UNAUTHORIZED));
        if (!current.isDemoVisitor()) {
            throw new BusinessException(ErrorCode.DEMO_ACCOUNT_REQUIRED);
        }
        if (current.isExpiredDemoVisitor(now)) {
            throw new BusinessException(ErrorCode.DEMO_ACCOUNT_EXPIRED);
        }
        matchingCleaner.close(memberId, now);
        jdbc.update("UPDATE match_cooldowns SET status = 'CANCELLED' WHERE member_id = ? AND status = 'ACTIVE'",
                memberId);
        jdbc.update("DELETE FROM match_opponent_exclusions WHERE lower_member_id = ? OR higher_member_id = ?",
                memberId, memberId);
        // 상태방 취소·노쇼 쿨타임은 하루 누적 횟수로 길어진다. 초기화 뒤 첫 취소는 다시 첫 단계여야 한다.
        jdbc.update("DELETE FROM match_penalty_events WHERE member_id = ?", memberId);
        // demo_reset_at 이전 만남은 완료 잠금 판정에서 빠진다(MatchGroupRepository).
        jdbc.update("""
                UPDATE members
                SET manner_temperature = ?, penalty_score = 0, demo_reset_at = ?, updated_at = ?
                WHERE id = ?
                """, DEFAULT_MANNER_TEMPERATURE, now, now, memberId);
        return new DemoResetResult(current.getStatus());
    }

    public record DemoResetResult(String memberStatus) {
    }

    private Member issue(String deviceId, String clientIp, OffsetDateTime now) {
        String ipHash = hash(clientIp == null ? "" : clientIp);
        Integer recent = jdbc.queryForObject(
                "SELECT count(*) FROM demo_issuances WHERE ip_hash = ? AND created_at > ?",
                Integer.class, ipHash, now.minus(RATE_WINDOW));
        if (recent != null && recent >= properties.createLimitPerIpPerHour()) {
            throw new BusinessException(ErrorCode.DEMO_LOGIN_RATE_LIMITED);
        }
        if (members.countLiveDemoVisitors(now) >= properties.activeAccountCap()) {
            throw new BusinessException(ErrorCode.DEMO_ACCOUNT_CAP_REACHED);
        }
        Member member = members.saveAndFlush(Member.createDemoVisitor(
                "demo-" + UUID.randomUUID(),
                NICKNAME_PREFIX + String.format("%04d", random.nextInt(10_000)),
                deviceId,
                now.plus(properties.accountTtl())));
        jdbc.update("INSERT INTO demo_issuances(member_id, ip_hash, created_at) VALUES (?, ?, ?)",
                member.getId(), ipHash, now);
        return member;
    }

    private void requireEnabled() {
        if (!properties.enabled()) {
            throw new BusinessException(ErrorCode.DEMO_LOGIN_DISABLED);
        }
    }

    private static String requireDeviceId(String deviceId) {
        if (deviceId == null || !DEVICE_ID.matcher(deviceId).matches()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE);
        }
        return deviceId;
    }

    /** IP 원문은 저장하지 않는다. 같은 IP인지만 비교할 수 있으면 된다. */
    private static String hash(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256을 사용할 수 없습니다.", exception);
        }
    }
}
