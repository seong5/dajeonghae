-- 프로필 대표 이미지 보관함.
--
-- profiles.avatar_url 은 사용자당 컬럼 하나라, 한 번 등록하면 이후 초대받는
-- 모든 그룹에서 같은 사진이 보인다. 그룹별로 다른 사진을 두는 구조가 아니다.
--
-- ── 공개 버킷으로 두는 이유와 그 대가 ──────────────────────
--
-- 보이는 범위가 두 층이고, 둘은 다르다.
--
--   ① avatar_url 이라는 **문자열**  → RLS 가 지킨다.
--      "profiles: 본인과 같은 그룹 멤버만 조회" (20260811054614_rls.sql)
--      나와 그룹을 하나라도 공유하는 사람만 읽을 수 있다.
--
--   ② 그 URL 이 가리키는 **파일**   → 여기 버킷 설정이 정한다.
--      public = true 이므로, URL 을 아는 사람은 그룹과 무관하게 볼 수 있다.
--
-- 그래서 경로를 `<uid>/<랜덤>.jpg` 로 만들어 추측을 막는다. uid 를 알아도
-- 파일명을 모르면 찾지 못한다. 대신 **URL 이 밖으로 새면 영구 공개**다.
--
-- 비공개 버킷 + 서명 URL 로 가면 유출이 시한부가 되지만, 멤버 목록마다 N개씩
-- 서명 URL 을 발급해야 해서 느려지고 캐시가 깨진다. 프로필 사진이라는 성격상
-- 공개 버킷이 맞다고 보고 이쪽을 골랐다.
-- 이 성질은 docs/legal/privacy.md 3장에 이용자에게도 밝혀 두었다.

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

-- 읽기 정책은 만들지 않는다 — public 버킷이라 익명으로 열린다.
-- 쓰기 3종만 "경로 첫 칸이 자기 uid" 로 묶는다.

create policy "avatars: 본인 폴더에만 올린다"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "avatars: 본인 파일만 바꾼다"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "avatars: 본인 파일만 지운다"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
