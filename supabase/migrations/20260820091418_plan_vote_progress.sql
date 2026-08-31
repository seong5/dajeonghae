-- 그룹 홈에서 "이 정하기가 어디까지 왔는지" 를 한 줄로 보여 주기 위한 뷰.
--
-- 지금까지 목록(fetchPlans)은 decision_plans 만 읽었다. 그래서 카드에 제목과 마감밖에
-- 없었고, "내가 눌렀나 · 몇 명이 눌렀나 · 후보는 몇 개인가" 를 알려면 하나씩 열어 봐야 했다.
--
-- option_vote_counts(20260818083203_freeze_final_counts.sql) 와 같은 방식이다 —
-- security_invoker 라 호출자의 RLS 가 그대로 걸린다. 즉 이 뷰에 따로 정책을 달 필요가 없고,
-- 남의 그룹 정하기는 decision_plans 정책에서 이미 걸러진다.
--
-- 박제 집계(options.final_likes)는 보지 않는다. 진행률은 open·tie 에서만 뜻이 있고,
-- 끝난 정하기에는 앱이 막대를 아예 그리지 않는다.
create or replace view public.plan_vote_progress
with (security_invoker = true)
as
select
  p.id as plan_id,

  (select count(*) from public.options o where o.plan_id = p.id)::int as option_count,

  -- 후보 하나에만 눌러도 "참여" 다. 참여율의 분자.
  -- options 와 votes 를 한꺼번에 조인하면 후보×표 만큼 행이 불어난다. 스칼라 서브쿼리가
  -- 읽기도 쉽고 votes_plan_idx (schema.sql) 를 그대로 탄다.
  (select count(distinct v.user_id) from public.votes v where v.plan_id = p.id)::int as voter_count,

  -- 분모를 앱에서 만들지 않는다. 그룹 홈은 멤버를 따로 읽어 오는데, 그게 아직 안 왔을 때
  -- 막대가 100% 로 튀었다가 줄어드는 꼴을 막는다.
  (select count(*) from public.group_members gm where gm.group_id = p.group_id)::int as member_count,

  exists(
    select 1 from public.votes v where v.plan_id = p.id and v.user_id = auth.uid()
  ) as i_voted

from public.decision_plans p;

comment on view public.plan_vote_progress is
  '정하기별 진행 상황(후보 수 · 참여자 수 · 그룹 인원 · 내가 눌렀는지). 그룹 홈 목록용.';
