package com.survey.meetorsolo.domain.demo.service;

import com.survey.meetorsolo.domain.auth.dto.AuthTokenResponse;
import com.survey.meetorsolo.domain.auth.service.AuthService;
import com.survey.meetorsolo.domain.demo.config.DemoProperties;
import com.survey.meetorsolo.domain.member.entity.Member;
import com.survey.meetorsolo.domain.member.repository.MemberRepository;
import com.survey.meetorsolo.global.error.ErrorCode;
import com.survey.meetorsolo.global.exception.BusinessException;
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
 * <p>상태 초기화는 지금 계정의 상태를 하나씩 되돌리지 않고 <b>새 체험 계정을 발급</b>한다.
 * 되돌리는 방식은 기능이 늘 때마다 빠뜨리는 상태가 생기지만, 새 계정에는 구조상 남은 상태가
 * 없어 "처음 로그인한 것과 같다"가 항상 보장된다. 이전 계정은 즉시 만료돼 로그인할 수 없다.
 */
@Service
public class DemoAccountService {

    /** 브라우저가 만든 무작위 식별값. UUID를 기대하지만 형식은 느슨하게 받는다. */
    private static final Pattern DEVICE_ID = Pattern.compile("[A-Za-z0-9-]{16,64}");
    /** 닉네임 규칙(2~12자, 한글·영문·숫자)에 맞춘다. 가입 화면에서 그대로 제출해도 통과해야 한다. */
    private static final String NICKNAME_PREFIX = "체험자";
    private static final Duration RATE_WINDOW = Duration.ofHours(1);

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
     * [상태 초기화하기]. 지금 체험자를 닫고 같은 기기로 새 체험자를 발급해 로그인한다.
     *
     * <p>이전 계정의 진행 중 매칭은 패널티 없이 닫는다. 그대로 두면 함께 묶인 가상 참가자가 다음
     * 신청에 쓰이지 못한다.
     */
    @Transactional
    public AuthTokenResponse reset(long memberId, String clientIp) {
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
        authService.revokeSession(memberId);
        current.expireDemoVisitor(now);
        // 동시 상한을 세기 전에 이전 계정의 만료를 DB에 반영한다. 반영 전이면 상한 근처에서
        // 초기화가 자기 자신 때문에 거절된다.
        members.saveAndFlush(current);
        return authService.issueSession(issue(current.getDemoDeviceId(), clientIp, now));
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
