-- 회원 탈퇴.
--
-- 정책: 개인의 것은 지우고, 모임이 함께 만든 기록은 익명화해 남긴다.
-- 모임을 남기는 이유("다른 분들이 계속 쓰고 있으므로")를 정하기 · 후보 ·
-- 그룹 일정까지 일관되게 적용한 것이다. docs/legal/terms.md 제12조 와
-- docs/legal/privacy.md 5장 이 이 동작을 이용자에게 약속하고 있으니,
-- 여기를 고치면 그 두 문서도 반드시 같이 고쳐야 한다.
--
--   지운다  계정 · 프로필 · 푸시 토큰 · 알림 기록 · 모임 소속 · 내가 누른 투표 · 개인 일정
--   남긴다  모임 · 정하기 · 후보 · 그룹 일정 (만든 사람만 「알 수 없음」)
--   방장이면  가장 먼저 들어온 멤버에게 자동 이양. 나 혼자면 모임째 삭제.

-- ── 1. 사람이 사라져도 모임의 기록은 남게 ───────────────────
--
-- 넷 다 not null + on delete cascade 였다. 그대로 두면 탈퇴할 때 모임이
-- 통째로 사라져 위 정책과 정반대가 된다.
--
-- options.created_by 를 빠뜨리면 안 된다. 확정된 후보를 올린 사람이 탈퇴하면
-- 그 후보가 지워지는데, decision_plans.confirmed_option_id 는 on delete set null
-- (20260811054505_schema.sql:204) 이라 "status='resolved' 인데 확정 후보가 없는"
-- 깨진 플랜이 남는다.

alter table public.groups
  alter column created_by drop not null,
  drop constraint groups_created_by_fkey,
  add  constraint groups_created_by_fkey
    foreign key (created_by) references public.profiles (id) on delete set null;

alter table public.decision_plans
  alter column created_by drop not null,
  drop constraint decision_plans_created_by_fkey,
  add  constraint decision_plans_created_by_fkey
    foreign key (created_by) references public.profiles (id) on delete set null;

alter table public.options
  alter column created_by drop not null,
  drop constraint options_created_by_fkey,
  add  constraint options_created_by_fkey
    foreign key (created_by) references public.profiles (id) on delete set null;

alter table public.events
  alter column owner_id drop not null,
  drop constraint events_owner_id_fkey,
  add  constraint events_owner_id_fkey
    foreign key (owner_id) references public.profiles (id) on delete set null;

-- ── 2. 탈퇴 RPC ─────────────────────────────────────────────
--
-- transfer_group_ownership (20260813052401) 과 같은 모양이다.
-- security definer 로 정책을 우회하고, 권한은 함수 안에서 직접 검사한다.
-- auth.users 를 지우려면 postgres 권한이 필요한데(authenticated 에는 없다),
-- security definer 가 그것을 준다. 그래서 Edge Function + service_role 키가
-- 따로 필요하지 않다.
create or replace function public.delete_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_group record;
  v_heir  uuid;
begin
  if v_uid is null then
    raise exception '로그인이 필요해요';
  end if;

  -- ── 방장으로 있는 모임 정리 ──
  --
  -- 반드시 계정 삭제보다 먼저 해야 한다. 프로필이 지워지면 group_members 도
  -- cascade 로 함께 사라져서 "내가 방장인 모임" 을 더는 찾을 수 없고,
  -- 멤버가 0명인 모임이 영영 남는다.
  for v_group in
    select group_id from public.group_members
    where user_id = v_uid and role = 'owner'
  loop
    -- 가장 먼저 들어온 다른 멤버. joined_at 이 같으면 user_id 로 갈라
    -- 누가 뽑히든 한 명으로 정해지게 한다.
    select user_id into v_heir
    from public.group_members
    where group_id = v_group.group_id and user_id <> v_uid
    order by joined_at, user_id
    limit 1;

    if v_heir is null then
      -- 나 혼자인 모임. 남겨 봐야 아무도 못 들어가므로 모임째 지운다.
      -- (정하기 · 후보 · 투표 · 그룹 일정이 cascade 로 함께 정리된다.)
      delete from public.groups where id = v_group.group_id;
    else
      update public.group_members
      set role = 'owner'
      where group_id = v_group.group_id and user_id = v_heir;
    end if;
  end loop;

  -- ── 개인 일정만 삭제 ──
  -- 그룹 일정은 남기고 주인만 「알 수 없음」이 된다(위 1번).
  delete from public.events
  where owner_id = v_uid and group_id is null;

  -- ── 계정 삭제 ──
  --
  -- 이 한 줄이 나머지를 전부 처리한다. auth.users 의 자식(sessions ·
  -- identities · one_time_tokens 등)이 모두 cascade 이고 public.profiles 도
  -- cascade 라, 거기서 group_members · votes · push_tokens ·
  -- notification_queue 가 cascade 로 지워진다.
  delete from auth.users where id = v_uid;
end;
$$;

-- PUBLIC 부터 회수해야 한다. anon 은 PUBLIC 의 멤버라서 anon 에서만 회수하면
-- 아무 효과가 없다 (20260811055646_harden_functions.sql 에서 잡았던 함정).
revoke execute on function public.delete_account() from public;
revoke execute on function public.delete_account() from anon;
grant  execute on function public.delete_account() to authenticated;
