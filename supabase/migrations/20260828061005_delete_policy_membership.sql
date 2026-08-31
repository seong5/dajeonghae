-- ============================================================
-- DELETE 정책에서 빠진 소속 검증을 채운다.
--
-- 20260825092732 가 UPDATE 의 with check 에서 같은 누락을 고쳤지만, DELETE 는
-- with check 가 없어 손댈 곳이 없었고 **using 절은 그대로 남았다.** 그래서
-- 그 마이그레이션이 세운 논리(*"한 번이라도 멤버였던 사람은 탈퇴·강퇴 뒤에도
-- group_id 를 갖고 있다"*)가 삭제에는 적용되지 않은 채였다.
--
-- ── 강퇴가 파괴를 막지 못했다 ──────────────────────────────
--
-- created_by = auth.uid() 나 owner_id = auth.uid() 는 내가 만든 행이면
-- **그룹에서 쫓겨난 뒤에도 언제나 참**이다. is_plan_open() 도 status 와 마감
-- 시각만 보고 소속을 보지 않는다. 그 결과 강퇴·탈퇴한 사람이 아직 할 수 있던 일:
--
--   · 자기가 만든 정하기 삭제 → cascade 로 후보 전부 · **모든 사람의 표** ·
--     확정되어 만들어진 그룹 일정까지 함께 사라진다
--   · 자기가 올린 후보 삭제 → 거기 달린 남들의 표도 cascade
--   · 자기가 만든 그룹 일정, 그리고 자기 정하기가 확정되며 자동 생성된 일정 삭제
--     (confirm_plan_option 이 owner_id 를 v_plan.created_by 로 넣는다)
--   · 자기 표 회수 — votes.user_id 는 group_members 가 아니라 profiles 를
--     참조하므로 강퇴돼도 표가 남아 있고, 그가 마음대로 뺄 수 있었다
--
-- 읽기는 이미 막혀 있었다. 즉 강퇴는 "보는 것"만 막고 "부수는 것"은 못 막았다.
--
-- ── 갈래별로 붙인다 ────────────────────────────────────────
--
-- 방장 갈래(is_group_owner)에는 붙이지 않는다. 그 함수가 이미 group_members 를
-- 보므로 소속을 함축한다. 작성자 갈래에만 붙여 중복 호출을 피한다
-- (20260825092732 가 events UPDATE 에 쓴 것과 같은 방식).
--
-- events 의 개인 일정은 group_id 가 null 이다. `group_id is null or ...` 로
-- 열어 두지 않으면 **자기 개인 일정을 못 지우게 된다.**
--
-- alter policy 로 바꾼다. drop 후 재생성하면 정책 이름과 대상 롤이 흔들린다.
--
-- ※ 이 조치로 강퇴된 사람의 표가 집계에 남고 본인도 뺄 수 없게 된다.
--   그건 20260828063754_drop_votes_on_leave 가 이어받아, 그룹을 떠나면 **결과가
--   아직 안 정해진 정하기(open · tie)** 에서 그 사람 표를 지운다.
-- ============================================================

-- ── decision_plans ──────────────────────────────────────────
alter policy "plans: 생성자 또는 방장만 삭제" on public.decision_plans
  using (
    (created_by = auth.uid() and public.is_group_member(group_id))
    or public.is_group_owner(group_id)
  );

-- ── options ─────────────────────────────────────────────────
alter policy "options: 등록자만 삭제 (진행 중일 때만)" on public.options
  using (
    created_by = auth.uid()
    and public.can_access_plan(plan_id)
    and public.is_plan_open(plan_id)
  );

-- 정책 이름 끝의 공백은 원본 그대로다. 바꾸면 alter 가 대상을 못 찾는다.
alter policy "options: 주인 없는 후보는 정하기 관리자가 정리 " on public.options
  using (
    created_by is null
    and public.can_access_plan(plan_id)
    and public.is_plan_open(plan_id)
    and exists (
      select 1 from public.decision_plans p
      where p.id = options.plan_id
        and (p.created_by = auth.uid() or public.is_group_owner(p.group_id))
    )
  );

-- ── events ──────────────────────────────────────────────────
alter policy "events: 작성자 또는 방장만 삭제" on public.events
  using (
    (owner_id = auth.uid() and (group_id is null or public.is_group_member(group_id)))
    or (group_id is not null and public.is_group_owner(group_id))
  );

-- ── votes ───────────────────────────────────────────────────
alter policy "votes: 본인 표만 취소 (진행 중일 때만)" on public.votes
  using (
    user_id = auth.uid()
    and public.can_access_plan(plan_id)
    and public.is_plan_open(plan_id)
  );
