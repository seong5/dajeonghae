-- ============================================================
-- 공개 버킷 두 개에 업로드 상한을 건다.
--
-- 쓰기 정책 자체는 튼튼하다 — avatars 는 경로 첫 칸이 uid, group-images 는
-- is_group_owner_path() 로 판정해서 남의 폴더에는 쓸 수 없다. 문제는
-- **내 폴더 안에서는 무엇이든 무제한**이었다는 것이다. 버킷을 만들 때
-- file_size_limit 과 allowed_mime_types 를 지정하지 않아 프로젝트 기본값만
-- 적용되고 있었다.
--
-- 그래서 이메일로 가입만 하면 누구나:
--   1) 수 GB 파일을 파일명만 바꿔 가며 반복 업로드 → 저장·에그레스 과금
--   2) text/html 을 올릴 수 있다. 두 버킷은 **public** 이므로
--      https://<project>.supabase.co/storage/v1/object/public/avatars/<uid>/x.html
--      이 로그인 없이 열린다 — 우리 도메인의 신뢰도를 빌린 피싱 페이지가 된다.
--
-- 앱이 이미지만 올린다는 것은 클라이언트 측 관례일 뿐이고, Storage REST API 는
-- 그대로 열려 있다. 경계는 버킷 설정에 둔다.
--
-- image/jpeg 는 반드시 포함해야 한다 — imageUpload.ts 의 uploadPublicImage 가
-- contentType: 'image/jpeg' 로 올린다. png·webp 는 나중에 업로드 경로를 넓힐
-- 여지로 함께 열어 둔다.
--
-- 5MB 는 넉넉한 값이다. usePickImage 가 정사각 크롭 + quality 0.5 로 받아서
-- 실제로는 수백 KB 이고, 지금 저장된 파일 중 가장 큰 것도 211KB 다.
-- 상한은 새 업로드에만 적용되므로 기존 파일은 영향받지 않는다.
-- ============================================================

update storage.buckets
   set file_size_limit    = 5242880,   -- 5 MiB
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
 where id in ('avatars', 'group-images');
