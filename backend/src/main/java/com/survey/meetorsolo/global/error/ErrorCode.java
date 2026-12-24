package com.survey.meetorsolo.global.error;

import org.springframework.http.HttpStatus;

public enum ErrorCode {

    INVALID_INPUT_VALUE(HttpStatus.BAD_REQUEST, "INVALID_INPUT_VALUE", "요청 값이 올바르지 않습니다."),
    VALIDATION_ERROR(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", "요청 값 검증에 실패했습니다."),
    OAUTH_LOGIN_FAILED(HttpStatus.BAD_REQUEST, "OAUTH_LOGIN_FAILED", "OAuth 로그인 처리에 실패했습니다."),
    /**
     * 관리자 ID/PW 로그인 실패(docs/30). 아이디 오류·비밀번호 오류·잠금·권한 없음을 구분하지
     * 않고 전부 이 code로 응답한다. 구분해서 알려주면 아이디 목록을 열거할 수 있다.
     */
    ADMIN_LOGIN_FAILED(HttpStatus.UNAUTHORIZED, "ADMIN_LOGIN_FAILED",
            "아이디 또는 비밀번호가 올바르지 않습니다."),
    UNAUTHORIZED(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "인증이 필요합니다."),
    /** 체험하기가 꺼져 있다(docs/33 5.1). 심사 기간에만 켠다. */
    DEMO_LOGIN_DISABLED(HttpStatus.NOT_FOUND, "DEMO_LOGIN_DISABLED", "지금은 체험하기를 이용할 수 없어요."),
    DEMO_LOGIN_RATE_LIMITED(HttpStatus.TOO_MANY_REQUESTS, "DEMO_LOGIN_RATE_LIMITED",
            "체험 계정을 너무 자주 만들었어요. 잠시 후 다시 시도해 주세요."),
    DEMO_ACCOUNT_CAP_REACHED(HttpStatus.SERVICE_UNAVAILABLE, "DEMO_ACCOUNT_CAP_REACHED",
            "체험 계정이 모두 사용 중이에요. 잠시 후 다시 시도해 주세요."),
    DEMO_ACCOUNT_EXPIRED(HttpStatus.UNAUTHORIZED, "DEMO_ACCOUNT_EXPIRED",
            "체험 시간이 끝났어요. 다시 체험하려면 [체험하기]를 눌러 주세요."),
    /** 댓글·후기·문의는 실제 사용자에게 보이거나 운영자가 처리하므로 체험 계정은 작성할 수 없다. */
    DEMO_ACCOUNT_WRITE_RESTRICTED(HttpStatus.FORBIDDEN, "DEMO_ACCOUNT_WRITE_RESTRICTED",
            "체험 계정은 작성할 수 없어요."),
    /** 체험자 전용 기능을 일반 회원이 호출했다. */
    DEMO_ACCOUNT_REQUIRED(HttpStatus.FORBIDDEN, "DEMO_ACCOUNT_REQUIRED", "체험 계정에서만 쓸 수 있어요."),
    /** 가상 참가자가 모두 다른 체험 매칭에 들어가 있다(docs/33 5.5). */
    DEMO_PARTNERS_BUSY(HttpStatus.SERVICE_UNAVAILABLE, "DEMO_PARTNERS_BUSY",
            "지금은 함께할 가상 참가자가 모자라요. 잠시 후 다시 신청해 주세요."),
    FORBIDDEN(HttpStatus.FORBIDDEN, "FORBIDDEN", "접근 권한이 없습니다."),
    MATCHING_INVALID_REQUEST(HttpStatus.BAD_REQUEST, "MATCHING_INVALID_REQUEST", "매칭 요청이 올바르지 않습니다."),
    MATCHING_RESOURCE_NOT_FOUND(HttpStatus.NOT_FOUND, "MATCHING_RESOURCE_NOT_FOUND", "매칭 리소스를 찾을 수 없습니다."),
    MATCHING_CONFLICT(HttpStatus.CONFLICT, "MATCHING_CONFLICT", "현재 상태에서는 매칭 요청을 처리할 수 없습니다."),
    MATCHING_COMPLETION_LOCKED(
            HttpStatus.CONFLICT,
            "MATCHING_COMPLETION_LOCKED",
            "현재 매칭 유효시간이 끝난 뒤 다시 신청할 수 있습니다."
    ),
    MATCHING_MEETING_POINT_NOT_READY(
            HttpStatus.CONFLICT,
            "MATCHING_MEETING_POINT_NOT_READY",
            "선택한 축제의 만남 장소를 준비하고 있습니다."
    ),
    /**
     * 매너온도가 낮아 매칭을 신청할 수 없다(docs/19 4.9 PR C).
     *
     * <p>문구에 "신고"를 쓰지 않는다. 온도가 낮은 이유는 곧 신고를 받았다는 뜻이고, 그것을
     * 그대로 적으면 같은 만남에 있던 사람 중 누가 신고했는지 좁힐 수 있다(docs/19 4.8
     * 신고자 보호). 대신 회복 방법을 알려 준다.
     */
    MATCHING_TEMPERATURE_RESTRICTED(
            HttpStatus.CONFLICT,
            "MATCHING_TEMPERATURE_RESTRICTED",
            "매너온도가 낮아 지금은 매칭을 신청할 수 없습니다."
    ),
    MATCHING_ARRIVAL_DEADLINE_EXCEEDED(
            HttpStatus.CONFLICT,
            "MATCHING_ARRIVAL_DEADLINE_EXCEEDED",
            "도착 예정 시간을 최종 마감 안으로 선택해주세요."
    ),
    MATCHING_ARRIVAL_OUT_OF_RANGE(
            HttpStatus.CONFLICT,
            "MATCHING_ARRIVAL_OUT_OF_RANGE",
            "만남 장소 근처에서 도착을 인증해주세요."
    ),
    MATCHING_LEAVE_NOT_ALLOWED(
            HttpStatus.CONFLICT,
            "MATCHING_LEAVE_NOT_ALLOWED",
            "지금은 만남에서 나갈 수 없습니다."
    ),
    REPORT_INVALID_REQUEST(HttpStatus.BAD_REQUEST, "REPORT_INVALID_REQUEST", "신고 요청이 올바르지 않습니다."),
    REPORT_RESOURCE_NOT_FOUND(HttpStatus.NOT_FOUND, "REPORT_RESOURCE_NOT_FOUND", "신고할 매칭 정보를 찾을 수 없습니다."),
    REPORT_WINDOW_EXPIRED(HttpStatus.CONFLICT, "REPORT_WINDOW_EXPIRED", "신고 가능한 기간이 지났습니다."),
    REPORT_CONFLICT(HttpStatus.CONFLICT, "REPORT_CONFLICT", "현재 상태에서는 신고를 접수할 수 없습니다."),
    REPORT_MEETING_NOT_HELD(HttpStatus.CONFLICT, "REPORT_MEETING_NOT_HELD",
            "만남이 성사되지 않은 매칭은 신고할 수 없습니다."),
    ADMIN_REPORT_INVALID_REQUEST(HttpStatus.BAD_REQUEST, "ADMIN_REPORT_INVALID_REQUEST", "관리자 신고 요청 값이 올바르지 않습니다."),
    ADMIN_REPORT_NOT_FOUND(HttpStatus.NOT_FOUND, "ADMIN_REPORT_NOT_FOUND", "신고 정보를 찾을 수 없습니다."),
    ADMIN_REPORT_STATUS_CONFLICT(HttpStatus.CONFLICT, "ADMIN_REPORT_STATUS_CONFLICT", "현재 신고 상태에서는 요청한 변경을 처리할 수 없습니다."),
    ADMIN_MEMBER_INVALID_REQUEST(HttpStatus.BAD_REQUEST, "ADMIN_MEMBER_INVALID_REQUEST", "관리자 회원 요청 값이 올바르지 않습니다."),
    ADMIN_MEMBER_NOT_FOUND(HttpStatus.NOT_FOUND, "ADMIN_MEMBER_NOT_FOUND", "회원 정보를 찾을 수 없습니다."),
    ADMIN_MEMBER_STATUS_CONFLICT(HttpStatus.CONFLICT, "ADMIN_MEMBER_STATUS_CONFLICT", "현재 회원 상태에서는 요청한 제재를 처리할 수 없습니다."),
    ADMIN_MEMBER_ACTIVE_MATCH_CONFLICT(HttpStatus.CONFLICT, "ADMIN_MEMBER_ACTIVE_MATCH_CONFLICT", "활성 매칭이 있는 회원은 현재 제재할 수 없습니다."),
    ADMIN_MEMBER_MANNER_TEMPERATURE_CONFLICT(HttpStatus.CONFLICT, "ADMIN_MEMBER_MANNER_TEMPERATURE_CONFLICT", "매너온도가 조회 시점과 달라졌습니다. 다시 확인해 주세요."),
    ADMIN_ACTION_IDEMPOTENCY_CONFLICT(HttpStatus.CONFLICT, "ADMIN_ACTION_IDEMPOTENCY_CONFLICT", "같은 Idempotency-Key가 다른 요청에 사용되었습니다."),
    ADMIN_SAFETY_ALERT_INVALID_REQUEST(HttpStatus.BAD_REQUEST, "ADMIN_SAFETY_ALERT_INVALID_REQUEST", "관리자 안전 알림 요청 값이 올바르지 않습니다."),
    ADMIN_SAFETY_ALERT_NOT_FOUND(HttpStatus.NOT_FOUND, "ADMIN_SAFETY_ALERT_NOT_FOUND", "안전 알림 정보를 찾을 수 없습니다."),
    ADMIN_SAFETY_ALERT_STATUS_CONFLICT(HttpStatus.CONFLICT, "ADMIN_SAFETY_ALERT_STATUS_CONFLICT", "현재 알림 상태에서는 요청한 변경을 처리할 수 없습니다."),
    MEMBER_SUSPENDED(HttpStatus.FORBIDDEN, "MEMBER_SUSPENDED", "이용이 일시 정지된 계정입니다."),
    MEMBER_BANNED(HttpStatus.FORBIDDEN, "MEMBER_BANNED", "이용이 영구 제한된 계정입니다."),
    MEMBER_INACTIVE(HttpStatus.FORBIDDEN, "MEMBER_INACTIVE", "현재 이용할 수 없는 계정입니다."),
    MEMBER_ALREADY_WITHDRAWN(HttpStatus.CONFLICT, "MEMBER_ALREADY_WITHDRAWN", "이미 탈퇴한 계정입니다."),
    MEMBER_REJOIN_BLOCKED(HttpStatus.FORBIDDEN, "MEMBER_REJOIN_BLOCKED", "탈퇴한 계정은 아직 다시 가입할 수 없습니다."),
    BLOCK_INVALID_REQUEST(HttpStatus.BAD_REQUEST, "BLOCK_INVALID_REQUEST", "차단 요청이 올바르지 않습니다."),
    BLOCK_RESOURCE_NOT_FOUND(HttpStatus.NOT_FOUND, "BLOCK_RESOURCE_NOT_FOUND", "차단할 매칭 정보를 찾을 수 없습니다."),
    BLOCK_WINDOW_EXPIRED(HttpStatus.CONFLICT, "BLOCK_WINDOW_EXPIRED", "차단 가능한 기간이 지났습니다."),
    BLOCK_CONFLICT(HttpStatus.CONFLICT, "BLOCK_CONFLICT", "현재 상태에서는 차단할 수 없습니다."),
    CONTENT_TARGET_NOT_FOUND(HttpStatus.NOT_FOUND, "CONTENT_TARGET_NOT_FOUND", "축제 또는 관광지 정보를 찾을 수 없습니다."),
    CONTENT_COMMENT_INVALID_REQUEST(HttpStatus.BAD_REQUEST, "CONTENT_COMMENT_INVALID_REQUEST", "댓글 요청이 올바르지 않습니다."),
    CONTENT_COMMENT_NOT_FOUND(HttpStatus.NOT_FOUND, "CONTENT_COMMENT_NOT_FOUND", "댓글을 찾을 수 없습니다."),
    CONTENT_COMMENT_FORBIDDEN(HttpStatus.FORBIDDEN, "CONTENT_COMMENT_FORBIDDEN", "본인이 작성한 댓글만 삭제할 수 있습니다."),
    CONTENT_COMMENT_PROFILE_REQUIRED(HttpStatus.FORBIDDEN, "CONTENT_COMMENT_PROFILE_REQUIRED", "닉네임을 설정한 뒤 댓글을 남길 수 있습니다."),
    CONTENT_COMMENT_TOO_FREQUENT(HttpStatus.TOO_MANY_REQUESTS, "CONTENT_COMMENT_TOO_FREQUENT", "댓글은 잠시 후 다시 남길 수 있습니다."),
    CONTENT_COMMENT_CHECKIN_REQUIRED(HttpStatus.FORBIDDEN, "CONTENT_COMMENT_CHECKIN_REQUIRED", "이 축제에 체크인한 뒤 댓글을 남길 수 있습니다."),
    INQUIRY_INVALID_REQUEST(HttpStatus.BAD_REQUEST, "INQUIRY_INVALID_REQUEST", "문의 요청이 올바르지 않습니다."),
    INQUIRY_NOT_FOUND(HttpStatus.NOT_FOUND, "INQUIRY_NOT_FOUND", "문의 정보를 찾을 수 없습니다."),
    INQUIRY_FORBIDDEN(HttpStatus.FORBIDDEN, "INQUIRY_FORBIDDEN", "본인이 등록한 문의만 확인할 수 있습니다."),
    INQUIRY_CLOSED(HttpStatus.CONFLICT, "INQUIRY_CLOSED", "종결된 문의입니다. 새 문의로 등록해 주세요."),
    INQUIRY_TOO_MANY_OPEN(HttpStatus.TOO_MANY_REQUESTS, "INQUIRY_TOO_MANY_OPEN", "답변을 기다리는 문의가 많습니다. 답변을 받은 뒤 다시 등록해 주세요."),
    ADMIN_INQUIRY_INVALID_REQUEST(HttpStatus.BAD_REQUEST, "ADMIN_INQUIRY_INVALID_REQUEST", "관리자 문의 요청 값이 올바르지 않습니다."),
    ADMIN_INQUIRY_NOT_FOUND(HttpStatus.NOT_FOUND, "ADMIN_INQUIRY_NOT_FOUND", "문의 정보를 찾을 수 없습니다."),
    ADMIN_INQUIRY_STATUS_CONFLICT(HttpStatus.CONFLICT, "ADMIN_INQUIRY_STATUS_CONFLICT", "현재 문의 상태에서는 요청한 변경을 처리할 수 없습니다."),
    INVALID_PROFILE_IMAGE(HttpStatus.BAD_REQUEST, "INVALID_PROFILE_IMAGE", "JPEG, PNG, WEBP 이미지 파일만 업로드할 수 있습니다."),
    PROFILE_IMAGE_TOO_LARGE(HttpStatus.PAYLOAD_TOO_LARGE, "PROFILE_IMAGE_TOO_LARGE", "프로필 이미지 파일 크기 제한을 초과했습니다."),
    PROFILE_IMAGE_NOT_FOUND(HttpStatus.NOT_FOUND, "PROFILE_IMAGE_NOT_FOUND", "등록된 프로필 이미지가 없습니다."),
    EMBEDDING_API_FAILED(HttpStatus.BAD_GATEWAY, "EMBEDDING_API_FAILED", "임베딩 생성에 실패했습니다."),
    AI_CONSENT_REQUIRED(HttpStatus.FORBIDDEN, "AI_CONSENT_REQUIRED", "AI 데이터 처리 동의가 필요합니다."),
    SIGNUP_CONSENT_REQUIRED(HttpStatus.BAD_REQUEST, "SIGNUP_CONSENT_REQUIRED", "이용약관과 개인정보처리방침 동의가 필요합니다."),
    OBJECT_STORAGE_ERROR(HttpStatus.BAD_GATEWAY, "OBJECT_STORAGE_ERROR", "이미지 저장소 처리에 실패했습니다."),
    NOT_FOUND(HttpStatus.NOT_FOUND, "NOT_FOUND", "요청한 리소스를 찾을 수 없습니다."),
    CHECKIN_OUT_OF_RANGE(HttpStatus.BAD_REQUEST, "CHECKIN_OUT_OF_RANGE", "체크인 가능 범위를 벗어났습니다."),
    // 반경 안으로 판정된 좌표를 믿어도 되는지를 보는 검사다. "범위를 벗어났다"와 원인이 다르므로
    // 문구도 섞이지 않게 쓴다(docs/32 3.1). 반경 밖인 사람에게는 CHECKIN_OUT_OF_RANGE가 나간다.
    LOW_LOCATION_ACCURACY(HttpStatus.BAD_REQUEST, "LOW_LOCATION_ACCURACY", "현재 위치를 정확히 확인하지 못했습니다. 실내나 지하라면 밖에서 다시 시도해 주세요."),
    FESTIVAL_LOCATION_UNAVAILABLE(HttpStatus.BAD_REQUEST, "FESTIVAL_LOCATION_UNAVAILABLE", "좌표 정보가 없는 축제는 체크인할 수 없습니다."),
    INTERNAL_SERVER_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_SERVER_ERROR", "서버 내부 오류가 발생했습니다.");

    private final HttpStatus status;
    private final String code;
    private final String message;

    ErrorCode(HttpStatus status, String code, String message) {
        this.status = status;
        this.code = code;
        this.message = message;
    }

    public HttpStatus getStatus() {
        return status;
    }

    public String getCode() {
        return code;
    }

    public String getMessage() {
        return message;
    }
}
