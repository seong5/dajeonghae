-- 동시 탈퇴로 모임에 방장이 사라지는 문제 수정.
--
-- 20260818071220_delete_account.sql 의 이양 로직은 이랬다.
--
--   select user_id into v_heir ... limit 1;                    -- ① 후계자 선택
--   update group_members set role='owner' where user_id = v_heir;  -- ② 승격
--
-- ①과 ② 사이에 그 후계자가 자기 탈퇴를 커밋하면 group_members 행이
-- cascade 로 사라진다. 그러면 ②는 0행을 갱신하고 **조용히 성공한다.**
-- 결과는 방장이 하나도 없는 모임이고, is_group_owner 가 늘 false 라
-- 이름 변경 · 내보내기 · 방장 넘기기 · 모임 삭제 · 동점 선택이 전부 죽는다.
-- 앱 안에 되살릴 방법이 없다.
--
-- plpgsql 함수가 한 트랜잭션인 것은 맞지만, 원자성은 내 트랜잭션 안만
-- 지켜 준다. READ COMMITTED 에서 남이 중간에 커밋한 것은 그대로 보인다.
--
-- 고치는 방법: 후계자를 고르기 전에 그 모임의 멤버 행을 잠근다.
-- 다른 사람의 탈퇴가 일으키는 cascade delete 도 같은 행에 잠금을 잡으므로,
-- 우리가 커밋할 때까지 기다리게 된다. ①과 ② 사이에 행이 사라질 수 없다.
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

  -- order by group_id 는 잠금 순서를 고정하기 위한 것이다.
  -- 두 사람이 같은 두 모임의 방장일 때 서로 반대 순서로 잠그면 교착이 난다.
  for v_group in
    select group_id from public.group_members
    where user_id = v_uid and role = 'owner'
    order by group_id
  loop
    -- 이 모임의 멤버 행을 잠근다. 아래 select 와 update 사이에
    -- 후계자가 사라지는 것을 막는 유일한 장치다.
    perform 1 from public.group_members
    where group_id = v_group.group_id
    for update;

    select user_id into v_heir
    from public.group_members
    where group_id = v_group.group_id and user_id <> v_uid
    order by joined_at, user_id
    limit 1;

    if v_heir is null then
      -- 나 혼자인 모임. 남겨 봐야 아무도 못 들어가므로 모임째 지운다.
      delete from public.groups where id = v_group.group_id;
    else
      update public.group_members
      set role = 'owner'
      where group_id = v_group.group_id and user_id = v_heir;

      -- 잠갔으니 여기까지 왔으면 반드시 1행이다. 그래도 확인한다 —
      -- 조용히 0행이 되는 것이 애초에 이 버그의 정체였다.
      if not found then
        raise exception '방장을 넘기지 못했어요 (모임 %)', v_group.group_id;
      end if;
    end if;
  end loop;

  delete from public.events
  where owner_id = v_uid and group_id is null;

  delete from auth.users where id = v_uid;
end;
$$;

revoke execute on function public.delete_account() from public;
revoke execute on function public.delete_account() from anon;
grant  execute on function public.delete_account() to authenticated;
