-- ============================================================
-- 개발용 최소 시드 — P1(그룹 설정 · 멤버 관리) 확인용
--
-- 화면 확인은 대부분 src/lib/fixtures.ts 의 목업이 맡는다.
-- 여기 있는 건 목업이 못 잡는 것 — 쓰기 경로 · RLS · 조인 shape — 을 보기 위한
-- 최소한이다. 방장 넘기기 / 내보내기는 대상 멤버가 없으면 렌더링조차 되지 않는다.
--
-- Supabase SQL Editor 에서 실행한다 (service_role).
-- 플랜 · 후보 · 투표는 일부러 넣지 않는다. pg_cron 이 마감 지난 플랜을 자동
-- 확정해 버려서 상태가 유지되지 않기 때문 — 그건 목업으로 본다.
-- ============================================================

-- ── 넣기 ────────────────────────────────────────────────────
-- profiles 는 handle_new_user() 트리거가 자동으로 만든다.
-- 닉네임은 raw_user_meta_data.nickname 에서 가져간다.
insert into auth.users (
  instance_id, id, aud, role, email,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at
)
values
  ('00000000-0000-0000-0000-000000000000',
   'eeeeeeee-0000-4000-8000-000000000101',
   'authenticated', 'authenticated', 'seed-jimin@dajeonghae.test',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"nickname":"지민"}'::jsonb,
   now(), now()),
  ('00000000-0000-0000-0000-000000000000',
   'eeeeeeee-0000-4000-8000-000000000102',
   'authenticated', 'authenticated', 'seed-haneul@dajeonghae.test',
   now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"nickname":"하늘"}'::jsonb,
   now(), now())
on conflict (id) do nothing;

-- ① 내가 방장인 그룹에 멤버를 붙인다 → 와이어프레임 15a
-- 대상 그룹 id 는 본인 그룹으로 바꿔서 쓴다.
--   select id, name from public.groups;
insert into public.group_members (group_id, user_id, role)
values
  ('bfec04cd-8fdd-4e20-abe9-913df6716e46', 'eeeeeeee-0000-4000-8000-000000000101', 'member'),
  ('bfec04cd-8fdd-4e20-abe9-913df6716e46', 'eeeeeeee-0000-4000-8000-000000000102', 'member')
on conflict (group_id, user_id) do nothing;

-- ② 내가 멤버인 그룹도 하나 필요하다 → 와이어프레임 15b(읽기 전용 변주).
-- 이게 없으면 멤버 시점 화면을 눈으로 확인할 방법이 없다.
-- 아래 'ef7dbaef-…' 는 본인 계정 id 로 바꿔서 쓴다.
--   select id from auth.users;
insert into public.groups (id, name, description, created_by)
values (
  'dddddddd-0000-4000-8000-000000000201',
  '커플',
  '지민이 만든 그룹 (시드)',
  'eeeeeeee-0000-4000-8000-000000000101'
)
on conflict (id) do nothing;

insert into public.group_members (group_id, user_id, role)
values
  ('dddddddd-0000-4000-8000-000000000201', 'eeeeeeee-0000-4000-8000-000000000101', 'owner'),
  ('dddddddd-0000-4000-8000-000000000201', 'ef7dbaef-4712-481f-8ce9-f1efc903c428', 'member')
on conflict (group_id, user_id) do nothing;


-- ── 확인 ────────────────────────────────────────────────────
-- select p.nickname, m.role
-- from public.profiles p
-- join public.group_members m on m.user_id = p.id
-- where m.group_id = 'bfec04cd-8fdd-4e20-abe9-913df6716e46'
-- order by m.joined_at;


-- ── 지우기 ──────────────────────────────────────────────────
-- auth.users → profiles → group_members 가 전부 on delete cascade 이고,
-- groups.created_by 도 cascade 라 지민이 만든 '커플' 그룹까지 같이 사라진다.
-- 그래서 이 한 줄이면 시드가 통째로 정리된다.
-- delete from auth.users
-- where id in (
--   'eeeeeeee-0000-4000-8000-000000000101',
--   'eeeeeeee-0000-4000-8000-000000000102'
-- );
