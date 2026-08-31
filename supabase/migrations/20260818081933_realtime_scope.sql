-- Realtime DELETE 로 남의 그룹 데이터가 새어 나가는 문제 차단.
--
-- ── 무엇이 문제였나 ─────────────────────────────────────────
--
-- Supabase 문서가 명시한 한계다:
--   "RLS policies are not applied to DELETE statements, because there is no way
--    for Postgres to verify that a user has access to a deleted record."
-- 행이 이미 지워졌으니 그 사람에게 접근 권한이 있었는지 확인할 방법이 없다.
--
--   INSERT / UPDATE  → RLS 적용됨. 멤버에게만 간다.
--   DELETE           → RLS 적용 안 됨. 구독한 모두에게 간다.
--
-- 여기에 20260811054835_realtime_cron.sql 이 세 테이블에 걸어 둔
-- `replica identity full` 이 겹쳤다. full 은 "행이 바뀔 때 이전 값도 전부 실어
-- 보내라" 는 설정이라, 삭제된 행이 **통째로** 브로드캐스트된다.
--
-- 앱은 filter: plan_id=eq.<id> 를 걸지만 **필터는 클라이언트가 정하는 것**이다.
-- 서버가 강제하지 않는다. 가입만 한 사람이 필터 없이 구독하면 남의 그룹
-- 투표가 그대로 들어온다.
--
--   votes   → {id, option_id, plan_id, user_id, value}  누가 무엇에 뭘 눌렀는지
--   options → {title, memo, place_name, address, lat, lng, …} 후보와 좌표까지
--
-- 투표 취소가 DELETE 다 (cast_vote 의 p_value = 0). 같은 버튼을 한 번 더 누르면
-- 취소되는 흔한 동작이라 DELETE 가 계속 발생한다. 게다가 회원 탈퇴를 붙이면서
-- **탈퇴 한 번에 그 사람이 모든 그룹에서 누른 표가 한꺼번에** 쏟아지게 됐다.
--
-- ── 어떻게 고치나 ───────────────────────────────────────────
--
-- 핵심은 useRealtimePlan 이 payload 를 한 번도 안 본다는 것이다. 무슨 이벤트가
-- 오든 fetchPlanDetail 로 다시 읽을 뿐이다. 그러니 후보·투표 내용을 굳이
-- 내보낼 이유가 없다. **"뭔가 바뀌었다" 는 신호만 있으면 된다.**
--
-- ① options·votes 를 브로드캐스트 대상에서 뺀다
-- ② replica identity 를 default 로 되돌린다 — DELETE 페이로드가 기본키만 남는다
-- ③ 후보·투표가 바뀌면 부모 plan 의 updated_at 만 톡 건드린다
--    → decision_plans UPDATE 이벤트가 나가고, 여기엔 RLS 가 정상 적용된다

-- ── ① 브로드캐스트에서 제거 ─────────────────────────────────
alter publication supabase_realtime drop table public.options;
alter publication supabase_realtime drop table public.votes;

-- ── ② 이전 값을 실어 보낼 이유가 없어졌다 ──────────────────
-- decision_plans 도 되돌린다. 이 테이블은 publication 에 남지만, default 면
-- DELETE 페이로드가 기본키뿐이라 제목·group_id 가 새지 않는다.
alter table public.options        replica identity default;
alter table public.votes          replica identity default;
alter table public.decision_plans replica identity default;

-- ── ③ 부모 plan 을 건드려 신호만 보낸다 ────────────────────
--
-- ★ security definer 가 반드시 필요하다.
--   20260811054614_rls.sql 의 "plans: 생성자 또는 방장만 수정" 정책 때문에,
--   평범한 멤버가 투표하면 트리거가 decision_plans 를 UPDATE 하려다 RLS 에
--   막히고 **투표 자체가 실패한다.** 함수 소유자 권한으로 실행해야 한다.
--   이걸 빼먹으면 앱이 조용히 깨진다.
create or replace function public.touch_parent_plan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.decision_plans
  set updated_at = now()
  where id = coalesce(new.plan_id, old.plan_id);
  return null;   -- after 트리거라 반환값은 무시된다
end;
$$;

-- 트리거 전용이라 누구도 직접 부를 일이 없다
-- (20260811055646_harden_functions.sql 과 같은 취급).
revoke execute on function public.touch_parent_plan() from public, anon, authenticated;

create trigger options_touch_plan
  after insert or update or delete on public.options
  for each row execute function public.touch_parent_plan();

create trigger votes_touch_plan
  after insert or update or delete on public.votes
  for each row execute function public.touch_parent_plan();

-- ── 감수한 비용 ─────────────────────────────────────────────
--
-- · 투표할 때마다 decision_plans 행도 갱신된다. 같은 정하기에 동시 접속자가
--   많으면 그 행이 경합 지점이 되지만, 2~20명 규모에선 의미 없다.
-- · updated_at 의 뜻이 "투표가 마지막으로 수정된 시각" 에서 "누가 뭐라도
--   건드린 시각" 으로 희석된다. 지금 이 컬럼을 읽는 앱 코드는 없다.
-- · 모임·정하기를 지울 때 cascade 로 지워지는 후보·투표마다 트리거가 돈다.
--   부모가 먼저 사라졌으면 update 가 0행이라 무해하다.
