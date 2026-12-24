package com.survey.meetorsolo.domain.demo.service;

import com.survey.meetorsolo.domain.member.entity.Member;
import com.survey.meetorsolo.domain.member.repository.MemberRepository;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * 가상 참가자 9명을 준비한다(docs/33 5.5).
 *
 * <p>체험하기가 켜진 서버가 뜰 때마다 실행되며 멱등하다. 이미 있는 계정은 그대로 두고 빠진
 * 계정만 만든다. 4인 체험 3건이 동시에 진행돼도 모자라지 않도록 9명이다.
 *
 * <p>여행 스타일을 서로 다르게 줘서 궁합 점수와 상태방의 상대 소개가 실제처럼 보이게 한다.
 */
@Component
@ConditionalOnProperty(name = "app.demo.enabled", havingValue = "true")
public class DemoVirtualParticipantBootstrap {

    private static final Logger log = LoggerFactory.getLogger(DemoVirtualParticipantBootstrap.class);

    /** 닉네임은 가입 화면 규칙(한글·영문·숫자)을 따른다. */
    static final List<Profile> PROFILES = List.of(
            new Profile("virtual-01", "여행자하늘", List.of("RELAXED", "PHOTO")),
            new Profile("virtual-02", "여행자바다", List.of("FOOD", "ACTIVE")),
            new Profile("virtual-03", "여행자노을", List.of("PHOTO", "CULTURE")),
            new Profile("virtual-04", "여행자들꽃", List.of("RELAXED", "FOOD")),
            new Profile("virtual-05", "여행자단풍", List.of("ACTIVE", "CULTURE")),
            new Profile("virtual-06", "여행자별빛", List.of("PHOTO", "FOOD")),
            new Profile("virtual-07", "여행자솔숲", List.of("RELAXED", "CULTURE")),
            new Profile("virtual-08", "여행자물결", List.of("ACTIVE", "PHOTO")),
            new Profile("virtual-09", "여행자구름", List.of("FOOD", "CULTURE")));

    private final MemberRepository members;
    private final JdbcTemplate jdbc;

    public DemoVirtualParticipantBootstrap(MemberRepository members, JdbcTemplate jdbc) {
        this.members = members;
        this.jdbc = jdbc;
    }

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void ensureParticipants() {
        int created = 0;
        for (Profile profile : PROFILES) {
            Member member = members.findByProviderAndProviderUserId(Member.PROVIDER_DEMO, profile.providerUserId())
                    .orElse(null);
            if (member == null) {
                member = members.saveAndFlush(Member.createDemoVirtual(profile.providerUserId(), profile.nickname()));
                created++;
            }
            for (String style : profile.travelStyles()) {
                jdbc.update("""
                        INSERT INTO member_travel_styles (member_id, style_code) VALUES (?, ?)
                        ON CONFLICT (member_id, style_code) DO NOTHING
                        """, member.getId(), style);
            }
        }
        if (created > 0) {
            log.info("가상 참가자를 준비했습니다. created={}, total={}", created, PROFILES.size());
        }
    }

    record Profile(String providerUserId, String nickname, List<String> travelStyles) {
    }
}
