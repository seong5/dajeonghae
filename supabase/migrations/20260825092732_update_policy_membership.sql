-- ============================================================
-- UPDATE 정책의 with check 에서 빠진 소속 검증을 되돌린다.
--
-- 0002(rls.sql) 에서 UPDATE 정책 넷이 with check 를 using 에서 그대로 복사하면서,
-- 같은 테이블 INSERT 정책에는 있던 **소속 검사**를 흘렸다.
--
-- with check 는 *바뀐 뒤의 행*을 평가한다. 그런데 owner_id = auth.uid() 나
-- created_by = auth.uid() 는 내가 만든 행이면 언제나 참이므로, 소속을 나타내는
-- 컬럼(group_id / plan_id)을 **남의 것으로 바꾸는 행위 자체가 막히지 않았다.**
--
-- 실제로 가능했던 일:
--   1) 내 개인 일정의 group_id 를 남의 모임으로 UPDATE
--      → 그 모임 전원 캘린더에 내가 쓴 제목·메모가 뜬다. 일반 멤버는 지우지도 못한다
--        (events DELETE 는 작성자 또는 방장만).
--   2) 내 정하기의 group_id 를 남의 모임으로 UPDATE
--      → cron 이 마감 시각에 확정하면서 enqueue_group_notification 이 v_plan.title
--        (내가 쓴 문자열)을 본문으로 그 모임 **전원에게 푸시**를 적재한다.
--        confirm_plan_option 이 events 행까지 만들어 1) 과 같은 결과가 자동으로 생긴다.
--   3) 내 후보/표의 plan_id 를 남의 모임 정하기로 UPDATE
--      → 비멤버가 남의 투표에 후보를 심고 한 표를 행사한다.
--
-- 필요한 것은 그룹 uuid 하나뿐이고, 앱이 groups.id 를 그대로 내려주므로
-- **한 번이라도 멤버였던 사람은 탈퇴·강퇴 뒤에도 그 값을 갖고 있다.**
--
-- 읽기 구멍은 아니다. SELECT 는 여전히 is_group_member / can_access_plan 이 막아,
-- 밀어넣을 수는 있어도 그 모임 데이터를 읽지는 못한다. 데이터 유출이 아니라
-- 괴롭힘·피싱 통로로 보는 것이 정확하다.
--
-- using 절은 손대지 않는다 — 「누가 고칠 자격이 있나」는 원래 맞았다.
-- drop 후 재생성 대신 alter policy 를 쓴다. 정책 이름과 대상 롤이 유지된다.
-- ============================================================

-- ── events ──────────────────────────────────────────────────
-- INSERT 정책은 (group_id is null or is_group_member(group_id)) 를 요구한다.
-- 작성자 갈래에만 그 조건을 넣는다. 방장 갈래는 is_group_owner(group_id) 가
-- 이미 **새 행의** 그룹을 검사하므로, 거기에 또 넣으면 방장이 자기 모임으로
-- 옮기는 정상 동작이 막힌다.
alter policy "events: 작성자 또는 방장만 수정" on public.events
  with check (
    (
      owner_id = auth.uid()
      and (group_id is null or public.is_group_member(group_id))
    )
    or (group_id is not null and public.is_group_owner(group_id))
  );

-- ── decision_plans ──────────────────────────────────────────
-- INSERT 정책의 is_group_member(group_id) 를 되살린다.
alter policy "plans: 생성자 또는 방장만 수정" on public.decision_plans
  with check (
    public.is_group_member(group_id)
    and (created_by = auth.uid() or public.is_group_owner(group_id))
  );

-- ── options ─────────────────────────────────────────────────
-- is_plan_open 은 "그 정하기가 열려 있나" 만 볼 뿐 호출자가 그 모임 멤버인지
-- 보지 않는다. INSERT 정책에 있던 can_access_plan 을 되살린다.
alter policy "options: 등록자만 수정 (진행 중일 때만)" on public.options
  with check (
    public.can_access_plan(plan_id)
    and created_by = auth.uid()
    and public.is_plan_open(plan_id)
  );

-- ── votes ───────────────────────────────────────────────────
alter policy "votes: 본인 표만 변경 (진행 중일 때만)" on public.votes
  with check (
    user_id = auth.uid()
    and public.can_access_plan(plan_id)
    and public.is_plan_open(plan_id)
  );
