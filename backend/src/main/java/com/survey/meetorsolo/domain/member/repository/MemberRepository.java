package com.survey.meetorsolo.domain.member.repository;

import com.survey.meetorsolo.domain.member.entity.Member;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface MemberRepository extends JpaRepository<Member, Long> {

    Optional<Member> findByProviderAndProviderUserId(String provider, String providerUserId);

    @Query(value = "SELECT * FROM members WHERE id = :memberId FOR UPDATE", nativeQuery = true)
    Optional<Member> findByIdForUpdate(@Param("memberId") long memberId);

    /**
     * 테스트 계정인지. 체크인이 GPS 반경 검증을 면제할지 판단하는 데만 쓴다.
     *
     * <p>회원 전체를 읽지 않고 존재 여부만 조회한다. 체크인은 요청마다 지나가는 경로이고
     * 필요한 값은 boolean 하나뿐이다. 탈퇴 회원은 {@code withdraw()}가 표시를 지우므로
     * 상태 조건을 따로 걸지 않아도 면제 대상이 되지 않는다.
     */
    boolean existsByIdAndTestAccountIsTrue(long memberId);

    /** 체험자 또는 가상 참가자인지. 글쓰기 차단에 쓴다(docs/33 5.1). */
    boolean existsByIdAndDemoKindIsNotNull(long memberId);

    /** 같은 기기의 만료 전 체험자. 다시 [체험하기]를 누르면 이 계정으로 들어간다(docs/33 5.1). */
    @Query(value = """
            SELECT * FROM members
            WHERE demo_kind = 'VISITOR'
              AND demo_device_id = :deviceId
              AND demo_expires_at > :now
              AND status IN ('PROFILE_REQUIRED', 'ACTIVE')
            ORDER BY demo_expires_at DESC, id DESC
            LIMIT 1
            FOR UPDATE
            """, nativeQuery = true)
    Optional<Member> findLiveDemoVisitorByDeviceForUpdate(
            @Param("deviceId") String deviceId,
            @Param("now") java.time.OffsetDateTime now
    );

    /** 동시에 살아 있는 체험자 수. 동시 상한 판정에 쓴다. */
    @Query(value = """
            SELECT count(*) FROM members
            WHERE demo_kind = 'VISITOR'
              AND demo_expires_at > :now
            """, nativeQuery = true)
    long countLiveDemoVisitors(@Param("now") java.time.OffsetDateTime now);

    @Modifying
    @Query("""
            UPDATE Member member
            SET member.penaltyScore = member.penaltyScore + :scoreDelta
            WHERE member.id = :memberId
            """)
    int increasePenaltyScore(
            @Param("memberId") long memberId,
            @Param("scoreDelta") int scoreDelta
    );
}
