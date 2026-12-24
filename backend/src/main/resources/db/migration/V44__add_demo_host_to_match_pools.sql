-- 가상 참가자 pool이 어느 체험자를 위해 들어왔는지(docs/33 5.5).
--
-- 가상 참가자는 자기를 부른 체험자, 그리고 같은 체험자를 위해 들어온 다른 가상 참가자하고만
-- 조합된다. 체험자가 두 명 동시에 신청해도 서로의 가상 참가자를 가져가지 않고, 가상 참가자끼리만
-- 묶인 그룹도 생기지 않는다. 일반 회원·체험자 pool은 항상 NULL이다.

ALTER TABLE match_pools
    ADD COLUMN demo_host_member_id BIGINT;

ALTER TABLE match_pools
    ADD CONSTRAINT fk_match_pools_demo_host FOREIGN KEY (demo_host_member_id)
        REFERENCES members (id) ON DELETE RESTRICT;

CREATE INDEX idx_match_pools_demo_host ON match_pools (demo_host_member_id, status)
    WHERE demo_host_member_id IS NOT NULL;
