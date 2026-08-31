-- 탈퇴자가 남긴 후보를 아무도 지울 수 없던 문제.
--
-- 20260818071220_delete_account.sql 이 options.created_by 를 on delete set null
-- 로 바꾸면서 생긴 부작용이다. 삭제 정책이
--
--   using (created_by = auth.uid() and public.is_plan_open(plan_id))
--
-- 하나뿐인데, created_by 가 null 이면 `null = uid` 는 참이 아니라 **null** 이고
-- RLS 는 참이 아니면 거부한다. 등록자는 계정째 사라졌고 방장 조항은 애초에 없다.
-- 진행 중인 정하기에 아무도 못 지우는 후보가 박힌다.
--
-- 범위는 좁다 — is_plan_open 이 status='open' and closes_at > now() 이므로
-- 마감된 정하기에서는 원래 누구도 후보를 못 지운다(등록자 본인도).
-- 막다른 길은 "진행 중 + 주인 없음" 한 칸뿐이다.
--
-- ── 범위를 왜 이렇게 좁혔나 ────────────────────────────────
--
-- 방장에게 **모든** 후보 삭제 권한을 주지 않는다. docs/wireframe-plan.md 가
-- "후보 삭제 RLS 는 등록자만" 을 의식적으로 정한 결정이라 그것은 건드리지 않는다.
-- created_by is null 인 것만, 그것도 진행 중일 때만 연다.
--
-- 권한자는 「정하기 생성자 또는 방장」이다. 새 개념을 만들지 않으려고
-- 20260811054614_rls.sql 의 "plans: 생성자 또는 방장만 삭제" 와 같은 조건을 썼다.
-- 화면의 canManage (plan/[planId]/index.tsx) 도 이미 같은 뜻이다.
--
-- 정책은 여러 개면 OR 로 합쳐지므로 기존 정책은 손대지 않는다.
create policy "options: 주인 없는 후보는 정하기 관리자가 정리 (진행 중일 때만)"
  on public.options for delete to authenticated
  using (
    created_by is null
    and public.is_plan_open(plan_id)
    and exists (
      select 1 from public.decision_plans p
      where p.id = options.plan_id
        and (p.created_by = auth.uid() or public.is_group_owner(p.group_id))
    )
  );
