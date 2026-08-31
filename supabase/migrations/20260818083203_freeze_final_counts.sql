-- 확정된 정하기의 득표수가 사후에 줄어드는 문제.
--
-- option_vote_counts 는 뷰라 조회할 때마다 votes 를 다시 센다. 그런데
-- votes.user_id 는 on delete cascade 라, 투표한 사람이 탈퇴하면 그 표가
-- 사라진다. 그래서 "좋아요 3표로 정해졌어요" 로 끝난 기록이 나중에 2표로
-- 보인다. confirmed_option_id 는 그대로라 결론은 안 바뀌지만, **숫자가 더 이상
-- 결론을 설명하지 못한다.** 극단적으로는 2등이던 후보가 1등처럼 보일 수 있다.
--
-- 표를 남겨 두는 방식(votes.user_id 를 set null)은 쓸 수 없다.
-- docs/legal/privacy.md 5장이 "내가 누른 투표" 를 바로 지운다고 약속했고,
-- 그게 프라이버시상으로도 맞다. **집계만 박제한다.**

alter table public.options
  add column final_likes    int,
  add column final_dislikes int;

comment on column public.options.final_likes is
  '정하기가 끝난 시점의 좋아요 수. 진행 중이면 null. 투표자 탈퇴로 집계가 흔들리지 않게 박제한다.';
comment on column public.options.final_dislikes is
  '정하기가 끝난 시점의 싫어요 수. 진행 중이면 null.';

-- ── 뷰가 알아서 골라 준다 ──────────────────────────────────
--
-- 소비자가 원하는 것은 하나같이 "끝났으면 그때 숫자, 진행 중이면 지금 숫자"다.
-- 뷰가 그걸 돌려주면 앱(planStore)도 확정 로직(resolution.sql)도 고칠 데가 없다.
-- 확정을 판정하는 시점에는 아직 박제 전이라 살아 있는 숫자를 본다.
--
-- final_* 는 o.id(기본키)에 함수적으로 의존하므로 group by 에 없어도 된다.
create or replace view public.option_vote_counts
with (security_invoker = true)
as
select
  o.id      as option_id,
  o.plan_id as plan_id,
  coalesce(o.final_likes,    count(*) filter (where v.value = 1)::int)  as likes,
  coalesce(o.final_dislikes, count(*) filter (where v.value = -1)::int) as dislikes,
  coalesce(o.final_likes - o.final_dislikes, coalesce(sum(v.value), 0)::int) as score
from public.options o
left join public.votes v on v.option_id = o.id
group by o.id, o.plan_id;

-- ── 박제 ────────────────────────────────────────────────────
create or replace function public.freeze_option_counts(p_plan_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.options o
  set final_likes    = c.likes,
      final_dislikes = c.dislikes
  from public.option_vote_counts c
  where c.option_id = o.id
    and o.plan_id = p_plan_id
    and o.final_likes is null;   -- 한 번만. 두 번 불려도 무해하다.
$$;

-- ── 언제 부르나 — 트리거로 잡는다 ──────────────────────────
--
-- confirm_plan_option() 안에 직접 넣지 않는다. 확정 경로가 셋(최다득표 /
-- 싫어요 최소 / 방장의 동점 선택)이고 승자 없이 끝나는 no_winner 갈래가 둘 더
-- 있는데, 그걸 다 찾아 고치려면 기존 함수들을 손으로 옮겨 적어야 한다.
-- 그러다 default 값이나 errcode 를 흘리면 확정 로직이 조용히 달라진다.
--
-- 대신 "정하기가 끝났다" 는 사실 하나만 본다. 상태가 종료 상태로 **바뀌는**
-- 순간에만 박제한다.
--
-- · 'tie' 는 일부러 넣지 않는다. 아직 끝난 것이 아니고, 방장이 고를 때
--   resolve_tie_manually 가 동점 1위 집합을 살아 있는 숫자로 다시 판정해야 한다.
--   tie → resolved 로 갈 때 여기서 잡힌다.
-- · 'cancelled' 도 넣지 않는다. 결과랄 것이 없다.
create or replace function public.freeze_counts_on_finalize()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status in ('resolved', 'no_winner')
     and old.status is distinct from new.status then
    perform public.freeze_option_counts(new.id);
  end if;
  return null;   -- after 트리거라 반환값은 무시된다
end;
$$;

-- `update of status` 는 SET 목록에 status 가 있을 때만 깨어난다.
-- 20260818081933_realtime_scope.sql 의 touch_parent_plan 은 updated_at 만
-- 건드리므로 여기에 걸리지 않는다. old/new 비교로 한 번 더 막아 둔다.
create trigger decision_plans_freeze_counts
  after update of status on public.decision_plans
  for each row execute function public.freeze_counts_on_finalize();

-- 트리거 전용 · 서버 전용. 20260811055646_harden_functions.sql 과 같은 취급이다.
revoke execute on function public.freeze_option_counts(uuid)   from public, anon, authenticated;
revoke execute on function public.freeze_counts_on_finalize()  from public, anon, authenticated;

-- ── 이미 끝나 있는 정하기 메우기 ───────────────────────────
-- 지금 살아 있는 숫자가 그대로 정답인 상태이므로 지금 박제해 둔다.
-- 나중에 누가 탈퇴해도 이 값들은 흔들리지 않는다.
update public.options o
set final_likes    = c.likes,
    final_dislikes = c.dislikes
from public.option_vote_counts c
join public.decision_plans p on p.id = c.plan_id
where c.option_id = o.id
  and o.final_likes is null
  and p.status in ('resolved', 'no_winner');
