-- ============================================================
-- 다정해 — 함수 권한/search_path 조이기
--
-- Supabase database linter 가 잡아 준 두 가지를 고친다.
--
-- (1) revoke ... from anon 이 듣지 않았다.
--     PostgreSQL 은 함수를 만들 때 PUBLIC 에게 EXECUTE 를 기본으로 준다.
--     anon 은 PUBLIC 의 멤버라서, PUBLIC 의 권한을 그대로 둔 채
--     anon 에게서만 revoke 해 봐야 아무 일도 일어나지 않는다.
--     → 반드시 PUBLIC 에서 먼저 회수하고, 필요한 역할에만 다시 부여해야 한다.
--     (함수 안에 auth.uid() 검사가 있어 실제로 뚫리진 않았지만 방어선이 한 겹 없었다)
--
-- (2) search_path 가 고정되지 않은 함수 4개.
--     호출자가 search_path 를 바꿔 같은 이름의 객체를 심을 여지를 없앤다.
-- ============================================================

-- ── (2) search_path 고정 ────────────────────────────────────
-- 본문은 그대로. set search_path = public 만 추가한다.

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.generate_invite_code()
returns text
language plpgsql
set search_path = public
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
  i int;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.groups g where g.invite_code = code);
  end loop;
  return code;
end;
$$;

create or replace function public.cast_vote(p_option_id uuid, p_value smallint)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_uid     uuid := auth.uid();
  v_plan_id uuid;
begin
  if v_uid is null then
    raise exception '로그인이 필요합니다' using errcode = '42501';
  end if;

  select plan_id into v_plan_id from public.options where id = p_option_id;

  if v_plan_id is null then
    raise exception '없는 후보예요' using errcode = 'P0002';
  end if;

  if p_value = 0 then
    delete from public.votes where option_id = p_option_id and user_id = v_uid;
    return;
  end if;

  insert into public.votes (option_id, plan_id, user_id, value)
  values (p_option_id, v_plan_id, v_uid, p_value)
  on conflict (option_id, user_id)
  do update set value = excluded.value, updated_at = now();
end;
$$;

create or replace function public.find_event_conflicts(
  p_starts_at        timestamptz,
  p_ends_at          timestamptz,
  p_exclude_event_id uuid default null
)
returns setof public.events
language sql
stable
set search_path = public
as $$
  select e.*
  from public.events e
  where e.starts_at < p_ends_at
    and e.ends_at   > p_starts_at
    and (p_exclude_event_id is null or e.id <> p_exclude_event_id)
  order by e.starts_at;
$$;

-- ── (1) PUBLIC 에서 EXECUTE 회수 ────────────────────────────

-- 트리거 전용 · 내부 헬퍼. 누구도 직접 부를 일이 없다.
revoke execute on function
  public.touch_updated_at(),
  public.handle_new_user(),
  public.notify_new_option(),
  public.generate_invite_code()
from public, anon, authenticated;

-- 앱이 부르는 RPC. PUBLIC 에서 걷어내고 로그인 사용자에게만 준다.
revoke execute on function
  public.create_group(text, text),
  public.join_group_by_code(text),
  public.rotate_invite_code(uuid),
  public.cast_vote(uuid, smallint),
  public.find_event_conflicts(timestamptz, timestamptz, uuid),
  public.count_conflicting_members(uuid, timestamptz, timestamptz)
from public, anon;

grant execute on function
  public.create_group(text, text),
  public.join_group_by_code(text),
  public.rotate_invite_code(uuid),
  public.cast_vote(uuid, smallint),
  public.find_event_conflicts(timestamptz, timestamptz, uuid),
  public.count_conflicting_members(uuid, timestamptz, timestamptz)
to authenticated;

-- 0002 의 멤버십 헬퍼도 같은 이유로 PUBLIC 에서 회수해 둔다.
-- (RLS 정책이 호출자 권한으로 평가되므로 authenticated 에는 남겨야 한다)
revoke execute on function
  public.is_group_member(uuid),
  public.is_group_owner(uuid),
  public.can_access_plan(uuid),
  public.is_plan_open(uuid),
  public.shares_group_with(uuid)
from public, anon;

grant execute on function
  public.is_group_member(uuid),
  public.is_group_owner(uuid),
  public.can_access_plan(uuid),
  public.is_plan_open(uuid),
  public.shares_group_with(uuid)
to authenticated;

-- 확정 계열은 0004 에서 이미 public 까지 회수했지만, 한 번 더 못박아 둔다.
revoke execute on function
  public.resolve_plan(uuid),
  public.resolve_due_plans(),
  public.confirm_plan_option(uuid, uuid, text),
  public.enqueue_closing_soon(interval),
  public.enqueue_group_notification(uuid, uuid, text, text, text, jsonb, uuid, boolean)
from public, anon, authenticated;

revoke execute on function public.resolve_tie_manually(uuid, uuid) from public, anon;
grant  execute on function public.resolve_tie_manually(uuid, uuid) to authenticated;

-- 참고: private.runtime_config 는 RLS 만 켜고 정책을 일부러 만들지 않았다.
-- "정책 없음 = 아무도 접근 못 함" 이 의도다. linter 의 INFO 는 무시해도 된다.
