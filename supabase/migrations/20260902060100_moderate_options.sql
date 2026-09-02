-- ============================================================
-- 방장 · 정하기 생성자가 후보를 지울 수 있게.
--
-- 지금까지 options DELETE 는 등록자 본인(20260901061239_rls_initplan.sql:130)과
-- 주인 없는 후보(같은 파일:141)뿐이었다. 그래서 누가 불쾌한 후보를 올리면
-- **그 모임 안에서 아무도 치울 수 없었다.** App Store 지침 1.2 는 신고를 받은
-- 콘텐츠를 24시간 안에 제거할 것을 요구하는데, 앱 안에 그것을 할 사람이
-- 없다는 뜻이었다.
--
-- 「주인 없는 후보는 정하기 관리자가 정리」 정책과 같은 모양에서
-- created_by is null 조건만 뺀 것이다. 정책은 OR 로 합쳐지므로 기존 권한은
-- 그대로 남는다.
--
-- is_plan_open() 을 유지하는 이유: 확정된 뒤에 후보를 지우면 집계와
-- confirmed_option_id 가 흔들린다(20260818071220 머리말이 짚은 그 문제).
-- 확정 뒤의 불쾌한 후보는 정하기 자체를 지우면 되고, 그 권한은 방장에게 이미 있다.
-- ============================================================

create policy "options: 정하기 관리자가 삭제 (진행 중일 때만)"
  on public.options for delete to authenticated
  using (
    can_access_plan(plan_id)
    and is_plan_open(plan_id)
    and exists (
      select 1
      from public.decision_plans p
      where p.id = options.plan_id
        and (p.created_by = (select auth.uid()) or is_group_owner(p.group_id))
    )
  );
