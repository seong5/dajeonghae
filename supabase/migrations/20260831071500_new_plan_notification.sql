-- ============================================================
-- new_plan — 정하기를 만들면 그룹에 알린다.
--
-- 무엇이 비어 있었나:
--   정하기 생성 자체를 알리는 트리거가 없었다. 날짜 정하기는 만들면서 후보를 함께 담기
--   때문에(new-plan.tsx) new_option 이 대신 나갔지만, **장소·기타 정하기는 후보 0개로
--   만들어져 아무 알림도 안 갔다.** "너희가 후보 올려봐" 하면 그룹의 아무도 모른 채
--   마감까지 간다. closing_soon 이 오긴 하나 마감 직전이라 늦다.
--   이 서비스가 없애겠다는 상황(「아무거나」 하다가 아무것도 안 정해짐)이 그대로 재현되는
--   자리라 메운다.
--
-- 본문의 "후보를 올려 주세요" 가 이 알림의 핵심이다. 구멍이 「아무도 후보를 안 올림」이라
-- 안내가 곧 해결책이다. 문구를 줄이면 절반만 메우게 된다.
-- ============================================================

-- ── kind 에 new_plan 추가 ───────────────────────────────────
alter table public.notification_queue
  drop constraint notification_queue_kind_check;

alter table public.notification_queue
  add constraint notification_queue_kind_check
  check (kind in ('new_plan', 'new_option', 'closing_soon', 'resolved', 'tie'));

-- 정하기당 한 번만 나가야 한다. new_option 만 여러 번 허용하는 기존 규칙을 잇는다.
drop index if exists public.notification_queue_once_idx;

create unique index notification_queue_once_idx
  on public.notification_queue (plan_id, user_id, kind)
  where kind in ('new_plan', 'closing_soon', 'resolved', 'tie');

-- ── 정하기 생성 알림 ────────────────────────────────────────
create or replace function public.notify_new_plan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nickname text;
begin
  -- 취소된 채로 만들어지는 경우는 없지만, 상태를 보고 보내는 규칙을 new_option 과 맞춘다.
  if new.status <> 'open' then
    return new;
  end if;

  select nickname into v_nickname from public.profiles where id = new.created_by;

  perform public.enqueue_group_notification(
    new.group_id,
    new.id,
    'new_plan',
    new.title,
    coalesce(v_nickname, '누군가') || '님이 정하기를 시작했어요. 후보를 올려 주세요',
    jsonb_build_object('planId', new.id, 'groupId', new.group_id),
    new.created_by   -- 만든 본인은 제외
  );

  return new;
end;
$$;

create trigger decision_plans_notify_new
  after insert on public.decision_plans
  for each row execute function public.notify_new_plan();

-- ── 만들면서 함께 담은 후보는 알리지 않는다 ─────────────────
--
-- 날짜 정하기는 후보를 여러 개 담을 수 있고, new_option 은 유니크 인덱스에서 일부러
-- 빠져 있어 담은 개수만큼 알림이 나간다. 여기에 new_plan 까지 얹으면 배너가 네댓 개 뜬다.
-- new_plan 이 이미 "시작됐어요" 를 알렸으니 같은 사람이 같은 순간에 담은 후보는 새 정보가
-- 아니다.
--
-- 시간 창으로 판정하는 이유: createPlan 과 addOptions 가 **별개 요청**이라 한 트랜잭션으로
-- 묶여 있지 않다(new-plan.tsx). 보통 1초 안쪽이고, 30초 안에 만든 사람이 후보를 더 올려도
-- "방금 시작한 정하기" 라 따로 알리지 않는 편이 맞다.
create or replace function public.notify_new_option()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan     public.decision_plans;
  v_nickname text;
begin
  select * into v_plan from public.decision_plans where id = new.plan_id;

  if v_plan.status <> 'open' then
    return new;
  end if;

  if new.created_by = v_plan.created_by
     and now() < v_plan.created_at + interval '30 seconds' then
    return new;
  end if;

  select nickname into v_nickname from public.profiles where id = new.created_by;

  perform public.enqueue_group_notification(
    v_plan.group_id,
    v_plan.id,
    'new_option',
    v_plan.title,
    coalesce(v_nickname, '누군가') || '님이 "' || new.title || '"을(를) 후보로 올렸어요',
    jsonb_build_object('planId', v_plan.id, 'groupId', v_plan.group_id, 'optionId', new.id),
    new.created_by   -- 등록한 본인은 제외
  );

  return new;
end;
$$;

revoke execute on function public.notify_new_plan() from public, anon, authenticated;
