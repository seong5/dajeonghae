-- ============================================================
-- 카카오 프로필 사진이 iOS 에서 안 뜨던 것.
--
-- 카카오는 프로필 사진 주소를 **http://** 로 줍니다
-- (raw_user_meta_data.avatar_url = 'http://k.kakaocdn.net/dn/…').
-- handle_new_user() 가 그 값을 그대로 넣어 왔는데, iOS 는 App Transport
-- Security 때문에 평문 HTTP 이미지를 차단합니다. 그래서 사진에 동의하고
-- 가입해도 「마이」 탭·멤버 목록·투표 결과 어디에도 사진이 뜨지 않고
-- 이름 첫 글자로 떨어졌습니다. 안드로이드에서만 보였습니다.
--
-- k.kakaocdn.net 은 https 로도 같은 파일을 내려 줍니다. 저장할 때 올려 둡니다.
--
-- app.json 에 NSAppTransportSecurity 예외를 두는 방법도 있지만, 그건 앱 전체의
-- 평문 통신을 여는 것이라 사진 한 장 때문에 할 일이 아닙니다. 표시 단계
-- (Avatar 컴포넌트)에서 고치는 것도 택하지 않았습니다 — 잘못된 것은 저장된
-- 값이므로, 가리면 데이터는 계속 틀린 채로 남습니다.
-- ============================================================

-- ── handle_new_user() 재정의 ─────────────────────────────────
-- 20260811054505_schema.sql:37-63 과 **아바타 표현식만** 다릅니다.
-- 닉네임 폴백 5단계 · left(…, 20) · nullif(trim(…), '') · on conflict 는
-- 원본 그대로입니다. (옮겨 적다가 로직을 흘린 전례가 있어 대조했습니다.)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, nickname, avatar_url)
  values (
    new.id,
    left(coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'nickname'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'preferred_username'), ''),
      '친구'
    ), 20),
    -- 카카오 CDN 주소만 https 로 올린다. 호스트 전체를 그룹으로 잡아
    -- 서브도메인 개수와 무관하게 동작하고, notkakaocdn.net 같은 유사
    -- 호스트에는 걸리지 않는다. 다른 공급자의 주소는 손대지 않는다.
    regexp_replace(
      nullif(trim(coalesce(
        new.raw_user_meta_data ->> 'avatar_url',
        new.raw_user_meta_data ->> 'picture',
        ''
      )), ''),
      '^http://(([a-z0-9-]+\.)*kakaocdn\.net/)',
      'https://\1'
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- 원본과 같은 하드닝. 20260811055646_harden_functions.sql 이 이 함수를
-- public/anon/authenticated 에서 회수해 두었는데, create or replace 는
-- 기존 ACL 을 유지하므로 다시 걸 필요는 없습니다. 명시만 해 둡니다.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- ── 기존 행 보정 ────────────────────────────────────────────

-- (a) 이미 http 로 저장된 주소를 https 로.
update public.profiles
   set avatar_url = regexp_replace(
         avatar_url,
         '^http://(([a-z0-9-]+\.)*kakaocdn\.net/)',
         'https://\1'
       )
 where avatar_url ~ '^http://([a-z0-9-]+\.)*kakaocdn\.net/';

-- (b) 트리거가 놓친 사진을 한 번만 채운다.
--
-- handle_new_user() 는 INSERT 트리거라 가입 순간에 딱 한 번 돕니다. 가입할 때
-- 사진 동의를 건너뛰었다가 나중에 동의하면, 카카오는 그 뒤 로그인부터
-- raw_user_meta_data 에 주소를 실어 보내지만 프로필은 영영 null 로 남습니다.
--
-- **이 보정은 지금이라서 안전합니다.** 출시 전이라 「사진을 일부러 지운 사람」이
-- 아직 없습니다. 지금 null 인 것은 전부 트리거가 놓친 것이지 사용자의 선택이
-- 아닙니다. 출시 후에는 같은 UPDATE 를 돌리면 안 됩니다 — 지운 사람의 사진이
-- 되살아납니다. 로그인마다 동기화하지 않는 이유도 같습니다.
update public.profiles p
   set avatar_url = regexp_replace(
         nullif(trim(coalesce(
           u.raw_user_meta_data ->> 'avatar_url',
           u.raw_user_meta_data ->> 'picture',
           ''
         )), ''),
         '^http://(([a-z0-9-]+\.)*kakaocdn\.net/)',
         'https://\1'
       ),
       updated_at = now()
  from auth.users u
 where u.id = p.id
   and p.avatar_url is null
   and nullif(trim(coalesce(
         u.raw_user_meta_data ->> 'avatar_url',
         u.raw_user_meta_data ->> 'picture',
         ''
       )), '') is not null;
