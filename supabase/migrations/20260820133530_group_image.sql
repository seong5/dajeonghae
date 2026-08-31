-- 모임 대표 이미지.
--
-- 지금까지 그룹은 어디서나 이름 첫 글자로만 구별됐다(홈의 GroupRow, 그룹 홈 머리).
-- 프로필 사진(20260818100845_avatar_storage.sql)과 **같은 구조**로 그룹에도 한 장 붙인다.
--
-- ── 왜 avatars 버킷을 재사용하지 않는가 ─────────────────────
--
-- avatars 정책은 "경로 첫 칸 = auth.uid()" 로 묶여 있다. 그룹 사진을 거기 두면
-- 올린 사람의 폴더에 들어가는데, 방장이 바뀌면(transfer_group_ownership) 새 방장은
-- 자기 uid 폴더가 아니라서 옛 파일을 지우지도 바꾸지도 못한다.
-- 그래서 버킷을 따로 두고 경로를 `<group_id>/<랜덤>.jpg` 로 만들어, 판정을
-- "그 그룹의 방장인가" 로 바꾼다. 소유자가 바뀌어도 권한이 따라간다.
--
-- ── 공개 버킷으로 두는 이유와 그 대가 ──────────────────────
--
-- avatars 와 판단이 같다. 보이는 범위가 두 층이고, 둘은 다르다.
--
--   ① groups.image_url 이라는 **문자열** → RLS 가 지킨다.
--      "groups: 멤버만 조회" (20260811054614_rls.sql) — 그 그룹 멤버만 읽는다.
--
--   ② 그 URL 이 가리키는 **파일**        → 여기 버킷 설정이 정한다.
--      public = true 이므로, URL 을 아는 사람은 모임과 무관하게 볼 수 있다.
--
-- 경로를 `<group_id>/<랜덤>.jpg` 로 만들어 추측을 막는다. group_id 를 알아도
-- 파일명을 모르면 찾지 못한다. 대신 **URL 이 밖으로 새면 영구 공개**다.
-- 이 성질은 docs/legal/privacy.md 3장에 이용자에게도 밝혀 두었다.

alter table public.groups add column image_url text;

-- ── 경로 → 방장 판정 헬퍼 ───────────────────────────────────
--
-- 정책 안에 `(storage.foldername(name))[1]::uuid` 를 직접 쓰면 안 된다.
-- 폴더명이 uuid 가 아닌 객체가 버킷에 하나라도 있으면 캐스트가 **에러를 던져**
-- 거부가 아니라 실패가 된다. 모양을 먼저 확인하고, 아니면 그냥 false 를 준다.
--
-- security definer 인 이유는 is_group_owner 와 같다 — group_members 를 직접
-- 조회하는 판정은 전부 헬퍼를 거친다 (20260811054614_rls.sql 머리말).
create or replace function public.is_group_owner_path(p_folder text)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select case
    when p_folder ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    then public.is_group_owner(p_folder::uuid)
    else false
  end;
$$;

insert into storage.buckets (id, name, public)
values ('group-images', 'group-images', true)
on conflict (id) do nothing;

-- 읽기 정책은 만들지 않는다 — public 버킷이라 익명으로 열린다.
-- 쓰기 3종만 "경로 첫 칸이 내가 방장인 그룹" 으로 묶는다.

create policy "group-images: 방장만 올린다"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'group-images'
    and public.is_group_owner_path((storage.foldername(name))[1])
  );

create policy "group-images: 방장만 바꾼다"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'group-images'
    and public.is_group_owner_path((storage.foldername(name))[1])
  )
  with check (
    bucket_id = 'group-images'
    and public.is_group_owner_path((storage.foldername(name))[1])
  );

create policy "group-images: 방장만 지운다"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'group-images'
    and public.is_group_owner_path((storage.foldername(name))[1])
  );
