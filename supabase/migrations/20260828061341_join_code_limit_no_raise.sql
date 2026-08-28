-- ============================================================
-- 초대코드 시도 상한이 실제로 세어지도록 고친다.
--
-- 바로 앞 마이그레이션(20260828060906_join_code_rate_limit)이 consume_rate_limit 을
-- 붙였지만 **아무것도 막지 못했다.** 검증에서 7회 연속 시도가 전부 통과했다.
--
-- ── 왜 안 세었나 ───────────────────────────────────────────
--
-- "존재하지 않는 초대코드예요" 를 raise 로 던지고 있었다. PostgREST 는 RPC 한 번을
-- 트랜잭션 하나로 돌리므로, 예외가 나가면 **그 호출에서 한 일이 전부 롤백된다 —
-- 방금 올린 카운터까지 함께.** 그래서 실패한 시도는 흔적을 남기지 않았다.
-- 하필 브루트포스가 하는 일이 실패한 시도뿐이라, 막으려던 것만 정확히 빠져나갔다.
--
-- 카카오 검색 쪽이 멀쩡한 이유가 여기서 드러난다. consume_kakao_search_quota() 는
-- 예외를 던지지 않고 boolean 을 돌려주고, 판단은 Edge Function 이 한다. 그래서
-- 카운터가 커밋된다. 같은 규칙을 여기에도 적용한다.
--
-- ── 없는 코드는 예외가 아니라 null 로 ──────────────────────
--
-- 정상적으로 return 해야 커밋된다. groupStore.joinByCode 에 이미
-- `if (!data) throw ...` 가 있어 앱은 문구만 바꾸면 된다.
--
-- 상한 초과(P0001)는 그대로 예외로 던진다. 그 호출의 증가분은 롤백되지만
-- **이전 시도들이 이미 커밋해 둔 값이 한도에 도달해 있으므로** 창이 지날 때까지
-- 계속 막힌다. 즉 한도에서 멈춰 있을 뿐 되돌아가지 않는다.
--
-- ※ 이 함수에서 앞으로 "정상적인 거절"을 추가할 때는 반드시 같은 규칙을 지킬 것.
--   raise 를 쓰는 순간 그 경로의 시도는 세어지지 않는다.
-- ============================================================

create or replace function public.join_group_by_code(p_code text)
returns public.groups
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_uid   uuid := auth.uid();
  v_group public.groups;
begin
  if v_uid is null then
    raise exception '로그인이 필요합니다' using errcode = '42501';
  end if;

  -- 코드를 찾기 전에 센다. 찾은 뒤에 세면 "존재하는가" 를 상한 없이 물을 수 있다.
  if not private.consume_rate_limit('join_code_min', v_uid, 5, interval '1 minute') then
    raise exception '초대코드를 너무 많이 시도했어요. 잠시 후 다시 해 주세요.'
      using errcode = 'P0001';
  end if;

  if not private.consume_rate_limit('join_code_hour', v_uid, 20, interval '1 hour') then
    raise exception '초대코드를 너무 많이 시도했어요. 잠시 후 다시 해 주세요.'
      using errcode = 'P0001';
  end if;

  select * into v_group
  from public.groups
  where invite_code = upper(trim(p_code));

  -- ★ raise 가 아니라 null. 예외를 던지면 위 카운터가 함께 롤백된다.
  if v_group.id is null then
    return null;
  end if;

  insert into public.group_members (group_id, user_id, role)
  values (v_group.id, v_uid, 'member')
  on conflict (group_id, user_id) do nothing;

  return v_group;
end;
$$;

revoke execute on function public.join_group_by_code(text) from public, anon;
grant  execute on function public.join_group_by_code(text) to authenticated;
