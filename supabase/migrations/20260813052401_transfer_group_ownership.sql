-- 방장 넘기기.
--
-- RLS 에 "방장만 역할 변경" 정책은 이미 있지만, 승격 + 강등이 2행 업데이트라
-- 원자성이 필요하다. 게다가 자기 자신을 강등하는 두 번째 update 는 정책의
-- with check(is_group_owner(...)) 평가 시점이 미묘해진다. security definer 로
-- 정책을 우회하고, 대신 이 함수 안에서 권한을 직접 검사한다.
create or replace function public.transfer_group_ownership(
  p_group_id uuid,
  p_to_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception '로그인이 필요해요';
  end if;

  if not exists (
    select 1 from public.group_members
    where group_id = p_group_id and user_id = auth.uid() and role = 'owner'
  ) then
    raise exception '방장만 넘길 수 있어요';
  end if;

  if p_to_user_id = auth.uid() then
    raise exception '이미 방장이에요';
  end if;

  if not exists (
    select 1 from public.group_members
    where group_id = p_group_id and user_id = p_to_user_id
  ) then
    raise exception '그룹 멤버에게만 넘길 수 있어요';
  end if;

  -- 한 트랜잭션 안이라 중간 상태(방장 2명)는 밖에서 보이지 않는다.
  update public.group_members
  set role = 'owner'
  where group_id = p_group_id and user_id = p_to_user_id;

  update public.group_members
  set role = 'member'
  where group_id = p_group_id and user_id = auth.uid();
end;
$$;

-- PUBLIC 부터 회수해야 한다. anon 은 PUBLIC 의 멤버라서 anon 에서만 회수하면
-- 아무 효과가 없다 (20260811055646_harden_functions.sql 에서 잡았던 함정).
revoke execute on function public.transfer_group_ownership(uuid, uuid) from public;
revoke execute on function public.transfer_group_ownership(uuid, uuid) from anon;
grant  execute on function public.transfer_group_ownership(uuid, uuid) to authenticated;
