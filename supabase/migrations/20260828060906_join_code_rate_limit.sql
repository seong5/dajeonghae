-- ============================================================
-- 초대코드에 시도 횟수 상한을 걸고, 코드를 암호학적 난수로 만든다.
--
-- ※ 이 파일의 join_group_by_code 는 곧바로 다음 마이그레이션
--   (20260828061341_join_code_limit_no_raise) 이 고쳐 쓴다. 여기 그대로 두면
--   상한이 **아무것도 막지 못한다** — 이유는 그 파일 머리말에 있다.
--   기록을 남기려고 되돌리지 않는다.
--
-- ── 무엇이 가능했나 ────────────────────────────────────────
--
-- join_group_by_code 에 시도 횟수 제한이 전혀 없었다. 세션 하나로 무제한
-- 호출이 가능하고, 성공과 실패가 완벽히 구분된다 (P0002 vs 그룹 행 반환).
-- 순수 온라인 브루트포스이고 유일한 제약은 PostgREST 처리량이었다.
--
-- 코드 공간은 32^6 ≈ 10.7억으로 넉넉하다. 문제는 **표적이 특정 모임이 아니라
-- "아무 남의 모임"이면 기대 시도 횟수가 10.7억 / 그룹수 로 줄어든다**는 것이다.
-- 모임이 늘수록 쉬워지는 구도라, 서비스가 잘될수록 위험해진다.
--
-- 그리고 뚫리면 정보 노출로 끝나지 않는다 — 성공 즉시 group_members 에
-- INSERT 되어 그 모임의 정하기·후보·표·일정과 **전원의 닉네임·아바타**를
-- 읽게 된다. 방장에게 통지도 없고 승인 절차도 없다.
--
-- ── 상한값의 근거 ──────────────────────────────────────────
--
-- 정상 이용자는 초대코드를 손에 쥐고 한 번 넣는다. 오타로 두세 번 더 넣는
-- 정도가 최대다. 분당 5 · 시간당 20 은 거기에 닿지 않으면서, 브루트포스를
-- 계정당 하루 480회로 눌러 10.7억 공간 앞에서 무의미하게 만든다.
--
-- 이메일 가입이 열려 있어 계정을 늘릴 수 있다는 점은 여전하다. 다만 그때는
-- 계정 생성이 병목이 되고, 그건 Supabase Auth 쪽에서 볼 문제다.
--
-- 성공한 참여도 함께 센다. 유효한 코드를 들고 두드리는 것도 막을 이유가
-- 있고, 실패에만 걸면 "코드가 존재하는가" 를 상한 없이 물을 수 있게 된다.
--
-- 두 검사를 and 가 아니라 if 로 나눈 이유는 20260826092740 과 같다 —
-- SQL 의 and 는 평가 순서를 보장하지 않아, 분당에 걸린 요청이 시간당 몫까지
-- 함께 태울 수 있다.
--
-- ── random() 을 gen_random_bytes 로 ────────────────────────
--
-- generate_invite_code() 가 random() 을 썼다. 암호학적으로 안전하지 않고
-- 세션당 시드가 예측 가능해서, 이론적으로 탐색 공간을 크게 줄일 수 있다.
-- pgcrypto 가 이미 extensions 스키마에 설치돼 있으므로 그것을 쓴다.
--
-- 알파벳이 32자이고 256 % 32 = 0 이라 바이트를 32로 나눈 나머지에 **치우침이
-- 없다.** (알파벳 길이를 바꾸면 이 성질이 깨지므로 그때 다시 봐야 한다.)
-- search_path 가 public 이라 extensions. 를 명시한다.
-- ============================================================

create or replace function public.generate_invite_code()
returns text
language plpgsql
set search_path = public
as $$
declare
  -- 헷갈리는 글자(I·O·0·1)를 뺀 32자. 사람이 불러 주고 받아 적는 코드다.
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea;
  code  text;
  i     int;
begin
  loop
    bytes := extensions.gen_random_bytes(6);
    code := '';
    for i in 0..5 loop
      -- 256 % 32 = 0 이라 modulo 치우침 없음
      code := code || substr(alphabet, 1 + (get_byte(bytes, i) % 32), 1);
    end loop;
    exit when not exists (select 1 from public.groups g where g.invite_code = code);
  end loop;
  return code;
end;
$$;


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

  -- 코드를 찾기 **전에** 센다. 찾은 뒤에 세면 "존재하는가" 를 상한 없이
  -- 물을 수 있다. 순서가 중요하다.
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

  if v_group.id is null then
    raise exception '존재하지 않는 초대코드예요' using errcode = 'P0002';
  end if;

  insert into public.group_members (group_id, user_id, role)
  values (v_group.id, v_uid, 'member')
  on conflict (group_id, user_id) do nothing;

  return v_group;
end;
$$;

-- 권한은 재정의로 초기화되므로 다시 건다 (20260811055646 의 규칙).
-- PUBLIC 부터 회수해야 anon·authenticated 회수가 유효하다.
revoke execute on function public.generate_invite_code() from public, anon, authenticated;
revoke execute on function public.join_group_by_code(text) from public, anon;
grant  execute on function public.join_group_by_code(text) to authenticated;
