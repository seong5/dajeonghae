-- RLS 정책의 auth.uid() 를 행마다 부르지 않게 한다.
--
-- ── 무엇이 문제였나 ─────────────────────────────────────────
--
-- auth.uid() 는 STABLE 이지만, 정책 표현식 안에서 컬럼과 함께 쓰이면 플래너가
-- 이것을 행 단위 필터의 일부로 보고 **읽는 행마다 다시 부른다.** 스칼라
-- 서브쿼리로 감싸면 InitPlan 이 되어 쿼리당 한 번만 평가되고, 그 뒤로는 상수처럼
-- 쓰인다.
--
--   user_id = auth.uid()            -- 100행 읽으면 100번
--   user_id = (select auth.uid())   -- 1번
--
-- 의미는 바뀌지 않는다. STABLE 은 "한 쿼리 안에서 값이 변하지 않는다" 는 선언이라,
-- 한 번 평가한 값을 재사용하는 것과 매번 평가하는 것의 결과가 같다. 권한이
-- 넓어지거나 좁아지지 않는다.
--
-- 체감되는 곳은 **한 쿼리가 여러 행을 읽는 정책**이다: notification_queue(알림
-- 목록) · events(캘린더) · options/votes(정하기 상세). push_tokens 처럼 늘 한 행인
-- 것은 이득이 거의 없지만 함께 고친다 — Supabase performance advisor 의
-- auth_rls_initplan 을 0 으로 만들어야 **다음에 새로 생긴 경고가 묻히지 않는다.**
--
-- ── 왜 alter policy 인가 ───────────────────────────────────
--
-- drop + create 로 다시 쓰면 이름 · 명령(for ...) · 롤(to ...)을 매번 옮겨 적어야
-- 하고, 그중 롤을 하나라도 흘리면 **조용히 데이터가 새는** 사고가 된다.
-- alter policy 는 표현식만 바꾸므로 그 여지가 아예 없다. INSERT 정책에 using 을
-- 쓰면 문법 오류로 즉시 실패하는 것도 안전장치다 (실수가 배포까지 가지 않는다).
--
-- ── 헬퍼 함수는 건드리지 않는다 ────────────────────────────
--
-- is_group_member · is_group_owner · can_access_plan · is_plan_open ·
-- shares_group_with 는 이미 전부 STABLE + security definer 다. 인자로 컬럼을 받아
-- 행마다 값이 달라질 수 있으니 감쌀 수도 없고, STABLE 이라 같은 인자에 대해서는
-- 이미 캐시된다. advisor 도 이것들은 지적하지 않는다.
--
-- ── ★ 이 파일이 아래 정책들의 현재 정의다 ──────────────────
--
-- 원래 정의는 20260811054614_rls.sql · 20260812062444_notification_read_state.sql ·
-- 20260818082246_orphan_option_cleanup.sql · 20260825092732_update_policy_membership.sql ·
-- 20260828061005_delete_policy_membership.sql 에 흩어져 있다. 이 파일이 표현식을
-- 덮어쓰므로, **앞으로 이 정책들을 고칠 때는 옛 파일이 아니라 여기서 출발할 것.**
-- 옛 파일을 읽고 낡은 정의를 믿는 것이 이 변경이 남기는 유일한 함정이다.
-- ============================================================


-- ── decision_plans ──────────────────────────────────────────
alter policy "plans: 그룹 멤버가 생성" on public.decision_plans
  with check (is_group_member(group_id) and created_by = (select auth.uid()));

alter policy "plans: 생성자 또는 방장만 수정" on public.decision_plans
  using      (created_by = (select auth.uid()) or is_group_owner(group_id))
  with check (
    is_group_member(group_id)
    and (created_by = (select auth.uid()) or is_group_owner(group_id))
  );

alter policy "plans: 생성자 또는 방장만 삭제" on public.decision_plans
  using (
    (created_by = (select auth.uid()) and is_group_member(group_id))
    or is_group_owner(group_id)
  );


-- ── events ──────────────────────────────────────────────────
alter policy "events: 내 일정 또는 소속 그룹 일정만 조회" on public.events
  using (
    owner_id = (select auth.uid())
    or (group_id is not null and is_group_member(group_id))
  );

alter policy "events: 직접 등록은 manual 만" on public.events
  with check (
    owner_id = (select auth.uid())
    and source = 'manual'
    and (group_id is null or is_group_member(group_id))
  );

alter policy "events: 작성자 또는 방장만 수정" on public.events
  using (
    owner_id = (select auth.uid())
    or (group_id is not null and is_group_owner(group_id))
  )
  with check (
    (owner_id = (select auth.uid()) and (group_id is null or is_group_member(group_id)))
    or (group_id is not null and is_group_owner(group_id))
  );

alter policy "events: 작성자 또는 방장만 삭제" on public.events
  using (
    (owner_id = (select auth.uid()) and (group_id is null or is_group_member(group_id)))
    or (group_id is not null and is_group_owner(group_id))
  );


-- ── group_members ───────────────────────────────────────────
alter policy "group_members: 본인 탈퇴 또는 방장의 내보내기" on public.group_members
  using (user_id = (select auth.uid()) or is_group_owner(group_id));


-- ── groups ──────────────────────────────────────────────────
alter policy "groups: 본인 명의로만 생성" on public.groups
  with check (created_by = (select auth.uid()));


-- ── notification_queue ──────────────────────────────────────
alter policy "notifications: 본인 알림만 조회" on public.notification_queue
  using (user_id = (select auth.uid()));

alter policy "notification_queue: 본인 것만 읽음 표시" on public.notification_queue
  using      (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));


-- ── options ─────────────────────────────────────────────────
alter policy "options: 진행 중인 투표에 멤버가 후보 등록" on public.options
  with check (
    can_access_plan(plan_id)
    and created_by = (select auth.uid())
    and is_plan_open(plan_id)
  );

alter policy "options: 등록자만 수정 (진행 중일 때만)" on public.options
  using      (created_by = (select auth.uid()) and is_plan_open(plan_id))
  with check (
    can_access_plan(plan_id)
    and created_by = (select auth.uid())
    and is_plan_open(plan_id)
  );

alter policy "options: 등록자만 삭제 (진행 중일 때만)" on public.options
  using (
    created_by = (select auth.uid())
    and can_access_plan(plan_id)
    and is_plan_open(plan_id)
  );

-- ※ 이름 끝의 공백은 원본 그대로다 (20260818082246_orphan_option_cleanup.sql).
--   지우면 같은 이름을 못 찾아 이 문장이 실패한다.
alter policy "options: 주인 없는 후보는 정하기 관리자가 정리 " on public.options
  using (
    created_by is null
    and can_access_plan(plan_id)
    and is_plan_open(plan_id)
    and exists (
      select 1
      from public.decision_plans p
      where p.id = options.plan_id
        and (p.created_by = (select auth.uid()) or is_group_owner(p.group_id))
    )
  );


-- ── profiles ────────────────────────────────────────────────
alter policy "profiles: 본인과 같은 그룹 멤버만 조회" on public.profiles
  using (id = (select auth.uid()) or shares_group_with(id));

alter policy "profiles: 본인만 생성" on public.profiles
  with check (id = (select auth.uid()));

alter policy "profiles: 본인만 수정" on public.profiles
  using      (id = (select auth.uid()))
  with check (id = (select auth.uid()));


-- ── push_tokens ─────────────────────────────────────────────
alter policy "push_tokens: 본인 것만 조회" on public.push_tokens
  using (user_id = (select auth.uid()));

alter policy "push_tokens: 본인 것만 등록" on public.push_tokens
  with check (user_id = (select auth.uid()));

alter policy "push_tokens: 본인 것만 갱신" on public.push_tokens
  using      (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

alter policy "push_tokens: 본인 것만 삭제" on public.push_tokens
  using (user_id = (select auth.uid()));


-- ── votes ───────────────────────────────────────────────────
--
-- cast_vote 는 security definer 가 **아니다**(20260811055646_harden_functions.sql).
-- 호출자 권한으로 돌므로 아래 세 정책이 투표마다 실제로 평가된다 — 여기가
-- 깨지면 앱의 핵심 동작이 멈춘다. 배포 후 반드시 투표를 눌러 볼 것.
alter policy "votes: 본인 표만 등록 (진행 중일 때만)" on public.votes
  with check (
    user_id = (select auth.uid())
    and can_access_plan(plan_id)
    and is_plan_open(plan_id)
  );

alter policy "votes: 본인 표만 변경 (진행 중일 때만)" on public.votes
  using      (user_id = (select auth.uid()) and is_plan_open(plan_id))
  with check (
    user_id = (select auth.uid())
    and can_access_plan(plan_id)
    and is_plan_open(plan_id)
  );

alter policy "votes: 본인 표만 취소 (진행 중일 때만)" on public.votes
  using (
    user_id = (select auth.uid())
    and can_access_plan(plan_id)
    and is_plan_open(plan_id)
  );
