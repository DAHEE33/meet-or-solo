package com.survey.meetorsolo.domain.demo.dto;

/** 브라우저에 저장한 무작위 기기 식별값. 같은 기기는 같은 체험 계정으로 들어간다. */
public record DemoLoginRequest(String deviceId) {
}
