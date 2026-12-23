package com.survey.meetorsolo.domain.demo.controller;

import com.survey.meetorsolo.domain.auth.dto.AuthTokenResponse;
import com.survey.meetorsolo.domain.auth.jwt.JwtProvider;
import com.survey.meetorsolo.domain.auth.service.AuthCookieFactory;
import com.survey.meetorsolo.domain.demo.dto.DemoAvailabilityResponse;
import com.survey.meetorsolo.domain.demo.dto.DemoLoginRequest;
import com.survey.meetorsolo.domain.demo.dto.DemoSessionResponse;
import com.survey.meetorsolo.domain.demo.service.DemoAccountService;
import com.survey.meetorsolo.global.error.ErrorCode;
import com.survey.meetorsolo.global.exception.BusinessException;
import com.survey.meetorsolo.global.response.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * 심사용 체험 계정(docs/33 5.1, 5.3).
 *
 * <p>입장 경로는 관리자 로그인과 같은 이유로 {@code /api/auth/} 아래에 둔다
 * ({@code AdminAuthController} 참고). 로그인 전에 부르는 API이기 때문이다.
 *
 * <p>[상태 초기화하기]는 로그인한 체험자가 부르므로 {@code /api/demo/reset}에 둔다. 그래야
 * {@code MemberAccessInterceptor}가 만료된 체험자를 막고, access token이 만료됐을 때 화면이
 * 자동으로 token을 갱신한 뒤 다시 부른다.
 */
@RestController
public class DemoAuthController {

    private static final String ACCESS_TOKEN_COOKIE = "access_token";

    private final DemoAccountService demoAccounts;
    private final JwtProvider jwtProvider;
    private final AuthCookieFactory cookies;

    public DemoAuthController(
            DemoAccountService demoAccounts,
            JwtProvider jwtProvider,
            @Value("${app.auth.cookie-secure}") boolean secureCookies
    ) {
        this.demoAccounts = demoAccounts;
        this.jwtProvider = jwtProvider;
        this.cookies = new AuthCookieFactory(secureCookies);
    }

    /** 로그인 화면이 [체험하기] 버튼을 보일지 정한다. */
    @GetMapping("/api/auth/demo")
    public ApiResponse<DemoAvailabilityResponse> availability() {
        return ApiResponse.success(new DemoAvailabilityResponse(demoAccounts.enabled()));
    }

    @PostMapping("/api/auth/demo/login")
    public ResponseEntity<ApiResponse<DemoSessionResponse>> login(
            @RequestBody DemoLoginRequest request,
            HttpServletRequest servletRequest
    ) {
        return withSession(demoAccounts.login(request.deviceId(), servletRequest.getRemoteAddr()));
    }

    /** 같은 계정의 매칭 상태만 되돌리므로 session은 그대로 둔다. */
    @PostMapping("/api/demo/reset")
    public ApiResponse<DemoSessionResponse> reset(
            @CookieValue(name = ACCESS_TOKEN_COOKIE, required = false) String accessToken
    ) {
        if (accessToken == null || accessToken.isBlank()) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED);
        }
        long memberId = jwtProvider.getMemberIdFromAccessToken(accessToken);
        return ApiResponse.success(new DemoSessionResponse(demoAccounts.reset(memberId).memberStatus()));
    }

    /** token은 HttpOnly cookie로만 보낸다. body에는 다음 화면을 고를 상태만 담는다. */
    private ResponseEntity<ApiResponse<DemoSessionResponse>> withSession(AuthTokenResponse tokens) {
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookies.token(
                        AuthCookieFactory.ACCESS_TOKEN,
                        tokens.accessToken(),
                        Duration.ofSeconds(tokens.accessTokenExpiresInSeconds())).toString())
                .header(HttpHeaders.SET_COOKIE, cookies.token(
                        AuthCookieFactory.REFRESH_TOKEN,
                        tokens.refreshToken(),
                        Duration.ofSeconds(tokens.refreshTokenExpiresInSeconds())).toString())
                .body(ApiResponse.success(new DemoSessionResponse(tokens.memberStatus())));
    }
}
