-- ============================================================
-- anon 에게서 public 스키마 테이블 권한을 명시적으로 회수한다.
--
-- 이 저장소는 테이블 GRANT 를 거의 하지 않고, Supabase 가 프로비저닝 때 걸어
-- 두는 기본 권한(anon·authenticated 에게 모든 테이블 all)에 기대 왔다. 지금은
-- **RLS 정책 26개가 하나도 빠짐없이 `to authenticated`** 라서 anon 은 어떤
-- 테이블에서도 행을 얻지 못한다. 즉 현재는 안전하다.
--
-- 문제는 그 안전이 **"정책을 하나도 anon 에게 열지 않았다"** 는 사실 하나에만
-- 걸려 있다는 것이다. 앞으로 누군가 `to public` 을 쓰거나(Postgres 에서 TO 를
-- 생략하면 PUBLIC = anon 포함이다) 대상 롤을 빠뜨리는 순간, 그 테이블은 로그인
-- 없이 열린다. 정책 한 줄의 실수가 곧 익명 공개가 되는 구조다.
--
-- 방어선을 정책이 아니라 권한에도 둔다. 권한 검사는 RLS 보다 먼저 일어나므로,
-- 이후 정책을 잘못 쓰더라도 anon 은 테이블에 닿지 못한다.
--
-- ── 무엇이 바뀌나 ──────────────────────────────────────────
--
-- 앱 동작에는 영향이 없다. 로그인 전 화면은 supabase.auth.* 만 부르고
-- PostgREST 테이블을 읽지 않으며, 로그인이 필요한 화면은 전부
-- Stack.Protected 뒤에 있다. kakao-search Edge Function 이 anon key 로 클라이언트를
-- 만들지만 **사용자 토큰을 실어 보내므로** PostgREST 는 그 요청을 authenticated
-- 로 본다.
--
-- 달라지는 것은 하나다 — 세션이 없는 상태로 테이블을 읽으면 지금까지는 빈 결과가
-- 왔지만 이제 permission denied 가 온다. 그런 호출은 어차피 잘못된 것이고,
-- 조용히 빈 값이 오는 것보다 드러나는 편이 낫다.
--
-- authenticated 는 건드리지 않는다. RLS 가 그쪽의 방어선이다.
-- service_role 도 건드리지 않는다 — dispatch-notifications 가 큐를 읽고 써야 한다.
--
-- ※ cron 세 개는 postgres 로 돈다(함수 소유자와 같음). service_role 에 서버 전용
--   함수 EXECUTE 를 따로 grant 할 필요가 없음을 확인했다.
-- ============================================================

revoke all on all tables in schema public from anon;

-- 앞으로 만들 테이블도 같은 규칙을 따르게 한다. 이걸 빠뜨리면 다음 마이그레이션이
-- 만드는 테이블은 다시 anon 에게 열린 채로 태어난다.
alter default privileges in schema public revoke all on tables from anon;
