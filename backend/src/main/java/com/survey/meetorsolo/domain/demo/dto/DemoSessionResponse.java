package com.survey.meetorsolo.domain.demo.dto;

/** 로그인 후 이동할 화면을 고르는 데 필요한 회원 상태. token은 cookie로만 보낸다. */
public record DemoSessionResponse(String memberStatus) {
}
