-- ============================================================
-- 취소한 흔적을 남긴다 — 누가 · 언제 · 어디서 멈췄는지.
--
-- 그동안 취소는 status 한 칸만 바꾸는 일이라 "이 정하기는 취소됐어요" 처럼
-- 주체 없는 문구밖에 쓸 수 없었다 (docs/wireframe-plan.md §7). 그리고 한 번
-- 취소하면 되돌릴 길이 없었다 — 되돌리려면 **어디로** 돌아가야 하는지를
-- 알아야 하는데, 그걸 어디에도 적어 두지 않았기 때문이다.
--
-- cancelled_from 이 그 답이다. tie 를 open 으로 되살리면 방장이 고르던
-- 단계가 통째로 사라지고, closes_at 이 이미 지났으므로 1분 뒤 cron 이
-- 같은 동점을 다시 만들어 낸다. 취소 직전 상태로 정확히 돌아가야 한다.
-- ============================================================

alter table public.decision_plans
  -- 취소한 사람이 탈퇴하면 null. 기록은 남기고 이름만 지운다
  -- (created_by 를 on delete set null 로 바꾼 20260818071220 과 같은 취급).
  add column cancelled_by   uuid references public.profiles (id) on delete set null,
  add column cancelled_at   timestamptz,
  -- 취소하기 직전의 상태. 다시 열 때 여기로 돌아간다.
  add column cancelled_from text check (cancelled_from in ('open', 'tie'));

-- ── 도장은 서버가 찍는다 ────────────────────────────────────
--
-- 앱이 cancelled_by 를 직접 써 넣게 두면 남의 이름으로 취소 도장을 찍을 수
-- 있다. RLS 「plans: 생성자 또는 방장만 수정」은 **누가 고치는지**만 보고
-- 컬럼 값까지는 보지 않기 때문이다. 앱은 status 만 쓰고, 나머지 셋은
-- 여기서 채운다.
--
-- 되돌릴 때(cancelled → open·tie)는 셋 다 지운다. 취소를 무른 것이지
-- "취소했다가 되살린 정하기" 라는 새 상태를 만든 것이 아니다.
create or replace function public.stamp_plan_cancellation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    new.cancelled_by   := auth.uid();
    new.cancelled_at   := now();
    new.cancelled_from := old.status;

  elsif old.status = 'cancelled' and new.status is distinct from 'cancelled' then
    new.cancelled_by   := null;
    new.cancelled_at   := null;
    new.cancelled_from := null;
  end if;

  return new;
end;
$$;

-- 트리거 전용이라 누구도 직접 부를 일이 없다
-- (20260811055646_harden_functions.sql 과 같은 취급).
revoke execute on function public.stamp_plan_cancellation() from public, anon, authenticated;

-- `update of status` 는 SET 목록에 status 가 있을 때만 깨어난다.
-- 20260818081933_realtime_scope.sql 의 touch_parent_plan 은 updated_at 만
-- 건드리므로 여기 걸리지 않는다. old/new 비교로 한 번 더 막아 둔다.
--
-- before 트리거다 — 같은 UPDATE 안에서 NEW 를 고쳐야 왕복이 한 번으로 끝난다.
-- 20260818083203 의 freeze 트리거(after)는 다른 테이블을 건드리므로 after 인 것이고,
-- 여기는 자기 행이라 before 가 맞다.
create trigger decision_plans_stamp_cancellation
  before update of status on public.decision_plans
  for each row execute function public.stamp_plan_cancellation();
