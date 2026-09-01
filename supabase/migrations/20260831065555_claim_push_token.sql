-- ============================================================
-- claim_push_token — 같은 기기에서 계정을 바꿔도 토큰 주인이 따라가게 한다.
--
-- 무엇이 문제였나:
--   usePushRegistration 이 upsert(onConflict: 'token') 로 "주인만 바꾸면 된다" 를
--   의도했는데, 그 경로가 INSERT … ON CONFLICT DO UPDATE 로 풀리면서
--   「push_tokens: 본인 것만 갱신」의 using (user_id = auth.uid()) 이 **기존 행**을
--   검사한다. 기존 행의 주인은 옛 계정이라 항상 거부된다.
--     new row violates row-level security policy (USING expression)
--   DELETE 정책도 본인 행만 지울 수 있어 앱이 스스로 빠져나갈 길이 없었다.
--
--   결과가 나쁘다. 토큰이 옛 주인에게 남으므로 **그 계정 앞으로 온 알림이 지금 기기를
--   쓰는 사람에게 배달된다.** 알림 본문에는 모임 이름과 후보 이름이 들어간다.
--   새 사용자는 반대로 자기 알림을 영영 못 받는다.
--
-- 왜 정책을 푸는 대신 함수를 두나:
--   UPDATE 의 using 을 느슨하게 하면 남의 토큰 행을 임의로 덮어쓸 수 있게 된다.
--   정책은 그대로 조이고 좁은 통로 하나만 연다 — create_group · join_group_by_code 와
--   같은 구조다. 이 통로는 **토큰 문자열을 아는 사람만** 지날 수 있는데, 토큰은 기기가
--   Expo 에서 발급받는 값이라 남의 것을 알 방법이 없다.
-- ============================================================

create or replace function public.claim_push_token(p_token text, p_platform text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception '로그인이 필요해요' using errcode = '42501';
  end if;

  if p_token is null or btrim(p_token) = '' then
    raise exception '푸시 토큰이 비어 있어요' using errcode = '22023';
  end if;

  -- platform 은 테이블 CHECK 가 다시 막지만, 여기서 먼저 걸러야 사유가 분명해진다.
  if p_platform not in ('ios', 'android', 'web') then
    raise exception '알 수 없는 플랫폼이에요' using errcode = '22023';
  end if;

  insert into public.push_tokens (token, user_id, platform)
  values (btrim(p_token), v_user, p_platform)
  on conflict (token) do update
    set user_id    = excluded.user_id,
        platform   = excluded.platform,
        updated_at = now();
end;
$$;

-- PUBLIC 부터 회수한다. anon 은 PUBLIC 의 멤버라서 anon 만 지목하면 아무 효과가 없다
-- (…_harden_functions.sql 이 실제로 겪은 함정).
revoke execute on function public.claim_push_token(text, text) from public, anon;
grant execute on function public.claim_push_token(text, text) to authenticated;

comment on function public.claim_push_token(text, text) is
  '이 기기의 푸시 토큰을 호출자 소유로 가져온다. 계정을 바꿔도 알림이 옛 주인에게 가지 않게 한다.';
