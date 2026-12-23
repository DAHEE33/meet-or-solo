package com.survey.meetorsolo.domain.demo.service;

import com.survey.meetorsolo.domain.member.repository.MemberRepository;
import com.survey.meetorsolo.global.error.ErrorCode;
import com.survey.meetorsolo.global.exception.BusinessException;
import org.springframework.stereotype.Component;

/**
 * 체험 계정의 글쓰기를 막는다(docs/33 5.1).
 *
 * <p>댓글(후기)은 실제 사용자에게 그대로 보이고, 문의는 운영자가 처리한다. 체험하기는 누구나
 * 누를 수 있는 버튼이라 운영에 이상한 글이 남을 수 있다. 조회와 매칭 시연에는 영향이 없다.
 */
@Component
public class DemoWriteGuard {

    private final MemberRepository members;

    public DemoWriteGuard(MemberRepository members) {
        this.members = members;
    }

    public void requireNotDemo(long memberId) {
        if (members.existsByIdAndDemoKindIsNotNull(memberId)) {
            throw new BusinessException(ErrorCode.DEMO_ACCOUNT_WRITE_RESTRICTED);
        }
    }
}
