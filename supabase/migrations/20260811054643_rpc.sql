-- ============================================================
-- 다정해 — 클라이언트용 RPC
-- ============================================================

-- ── 그룹 생성 ───────────────────────────────────────────────
-- 그룹 + 방장 멤버십을 한 트랜잭션에 만든다.
-- (멤버십이 생기기 전에는 groups select 정책에 걸려 RETURNING 이 실패하므로
--  security definer 로 감싼다.)
create or replace function public.create_group(
  p_name        text,
  p_description text default null
)
returns public.groups
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_group public.groups;
begin
  if v_uid is null then
    raise exception '로그인이 필요합니다' using errcode = '42501';
  end if;

  insert into public.groups (name, description, created_by)
  values (trim(p_name), nullif(trim(coalesce(p_description, '')), ''), v_uid)
  returning * into v_group;

  insert into public.group_members (group_id, user_id, role)
  values (v_group.id, v_uid, 'owner');

  return v_group;
end;
$$;

-- ── 초대코드로 참여 ─────────────────────────────────────────
create or replace function public.join_group_by_code(p_code text)
returns public.groups
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid   uuid := auth.uid();
  v_group public.groups;
begin
  if v_uid is null then
    raise exception '로그인이 필요합니다' using errcode = '42501';
  end if;

  select * into v_group
  from public.groups
  where invite_code = upper(trim(p_code));

  if v_group.id is null then
    raise exception '존재하지 않는 초대코드예요' using errcode = 'P0002';
  end if;

  insert into public.group_members (group_id, user_id, role)
  values (v_group.id, v_uid, 'member')
  on conflict (group_id, user_id) do nothing;

  return v_group;
end;
$$;

-- ── 초대코드 재발급 (방장만) ────────────────────────────────
create or replace function public.rotate_invite_code(p_group_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
begin
  if not public.is_group_owner(p_group_id) then
    raise exception '방장만 초대코드를 새로 만들 수 있어요' using errcode = '42501';
  end if;

  v_code := public.generate_invite_code();

  update public.groups set invite_code = v_code where id = p_group_id;

  return v_code;
end;
$$;

-- ── 투표 ────────────────────────────────────────────────────
-- p_value: 1 = 좋아요, -1 = 싫어요, 0 = 투표 취소
-- security invoker 이므로 RLS(멤버 여부·마감 여부)가 그대로 적용된다.
create or replace function public.cast_vote(p_option_id uuid, p_value smallint)
returns void
language plpgsql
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

-- ── 일정 충돌 감지 ──────────────────────────────────────────
-- 내가 보는 캘린더(개인 일정 + 소속 그룹 일정) 안에서 주어진 구간과 겹치는 일정.
-- security invoker 라 RLS 가 알아서 남의 일정을 걸러낸다.
create or replace function public.find_event_conflicts(
  p_starts_at        timestamptz,
  p_ends_at          timestamptz,
  p_exclude_event_id uuid default null
)
returns setof public.events
language sql
stable
as $$
  select e.*
  from public.events e
  where e.starts_at < p_ends_at
    and e.ends_at   > p_starts_at
    and (p_exclude_event_id is null or e.id <> p_exclude_event_id)
  order by e.starts_at;
$$;

-- ── 그룹 확정 일정 후보 시간대의 충돌 인원 수 ───────────────
-- kind='datetime' 투표에서 "이 시간대에 이미 일정 있는 사람 N명" 을 보여줄 때 사용.
create or replace function public.count_conflicting_members(
  p_group_id  uuid,
  p_starts_at timestamptz,
  p_ends_at   timestamptz
)
returns int
language sql
security definer
stable
set search_path = public
as $$
  select count(distinct m.user_id)::int
  from public.group_members m
  join public.events e
    on (e.owner_id = m.user_id or e.group_id in (
          select group_id from public.group_members gm where gm.user_id = m.user_id
       ))
  where m.group_id = p_group_id
    and public.is_group_member(p_group_id)   -- 호출자도 그 그룹 멤버여야 함
    and e.starts_at < p_ends_at
    and e.ends_at   > p_starts_at;
$$;

grant execute on function
  public.create_group(text, text),
  public.join_group_by_code(text),
  public.rotate_invite_code(uuid),
  public.cast_vote(uuid, smallint),
  public.find_event_conflicts(timestamptz, timestamptz, uuid),
  public.count_conflicting_members(uuid, timestamptz, timestamptz)
to authenticated;

revoke execute on function
  public.create_group(text, text),
  public.join_group_by_code(text),
  public.rotate_invite_code(uuid),
  public.cast_vote(uuid, smallint),
  public.count_conflicting_members(uuid, timestamptz, timestamptz)
from anon;
