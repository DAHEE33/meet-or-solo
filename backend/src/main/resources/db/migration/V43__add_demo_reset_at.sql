-- 체험자의 마지막 [상태 초기화하기] 시각(docs/33 5.3).
--
-- 체험자도 쿨타임·완료 잠금·매너온도를 일반 회원과 똑같이 받는다. 초기화는 그 제한을 되돌리는데,
-- 완료 잠금은 지난 만남 이력에서 계산하므로 이력을 지우지 않고 이 시각 이전 만남을 잠금 판정에서
-- 뺀다. 일반 회원과 가상 참가자는 항상 NULL이다.

ALTER TABLE members
    ADD COLUMN demo_reset_at TIMESTAMPTZ;

ALTER TABLE members
    ADD CONSTRAINT chk_members_demo_reset_at CHECK (demo_reset_at IS NULL OR demo_kind = 'VISITOR');
