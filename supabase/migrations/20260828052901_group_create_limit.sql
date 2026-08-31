-- ============================================================
-- 한 계정이 만들 수 있는 그룹 수에 상한을 건다. 무료 5개.
--
-- 지금은 세션 하나만 있으면 create_group 을 무한히 부를 수 있다. 카카오 로그인
-- 계정을 만드는 비용이 사실상 0 이므로(20260826092740 이 장소 검색에 대해 짚은
-- 것과 같은 구도), 한 사람이 groups 테이블과 초대코드 공간을 얼마든지 채울 수
-- 있다. invite_code 는 6자리 32진(약 10억)이라 당장 고갈되진 않지만,
-- generate_invite_code() 는 충돌할 때마다 groups 전체를 다시 훑는다.
--
-- ── 상한값 5의 근거 ────────────────────────────────────────
--
-- 이 앱의 그룹은 "친구 모임 · 커플 · 소모임"(AGENTS.md)이다. 한 사람이 **직접
-- 만드는** 방은 보통 1~3개고 나머지는 초대로 들어온다. 커플/가족 · 친구 모임 ·
-- 동아리를 다 담고도 남으면서, 그룹 1000개를 만들려면 계정이 200개 필요해지는 선이다.
--
-- 초대로 참여한 그룹은 세지 않는다 — created_by 가 남이라 애초에 안 잡힌다.
-- 참여를 막으면 남이 주도한 행동(초대)을 벌하게 되고, 그룹이 많을수록 쓰이는
-- 앱에서 참여 상한은 앱을 쓸 이유 자체를 줄인다.
--
-- 생성 **빈도** 제한은 두지 않는다. created_by 를 전부 세면 5개가 절대 상한이라
-- 「만들고 비워내기」 반복이 성립하지 않는다 — 6번째는 어떤 순서로도 막힌다.
--
-- ── 왜 트리거 한 곳인가 ────────────────────────────────────
--
-- 그룹이 생기는 길이 둘이다.
--   ① create_group() RPC — security definer 이고 소유자가 postgres 다.
--      테이블 소유자는 FORCE ROW LEVEL SECURITY 가 없으면 RLS 를 통째로
--      건너뛴다. public.groups 에 force 가 없으므로, RLS 의 with check 에
--      상한을 넣으면 **앱의 정상 경로에서 평가조차 되지 않는다.**
--      (20260811054643_rpc.sql 의 create_group 주석이 이 사실을 이미 인정한다)
--   ② "groups: 본인 명의로만 생성" 이 authenticated 에게 열어 둔 직접 INSERT.
--      anon key 만으로 supabase.from('groups').insert({created_by: 내 uid}) 가 된다.
--      create_group 안에만 검사를 넣으면 이 길이 그대로 통과한다.
--
-- 트리거는 소유자·RLS·security definer 와 무관하게 항상 발화하는 유일한
-- 지점이라, 두 길을 한 번에 덮고 숫자도 한 곳에만 산다.
--
-- ── created_by 를 지키지 않으면 위 전부가 무의미하다 ───────
--
-- "groups: 방장만 수정" 은 with check(is_group_owner(id)) 뿐, 컬럼을 가리지 않는다.
-- 그룹 5개를 만든 뒤 update groups set created_by = null 하면(나는 방장이므로
-- RLS 통과) 카운트가 0 이 되어 상한이 사라지고, 남의 uuid 로 바꾸면 그 사람의
-- 몫을 대신 태울 수 있다. RLS 는 행 단위라 이걸 막지 못한다 — 컬럼 권한으로
-- 좁힌다 (20260812062444_notification_read_state.sql 이 read_at 에 쓴 수법).
--
-- ── 요금제(profiles.plan)는 지금 만들지 않는다 ─────────────
--
-- pro 를 팔 계획은 아직 없다. 아무도 읽지 않는 컬럼을 넣으면 "사용자가 자기
-- 등급을 pro 로 UPDATE 하는 것"을 막으려고 profiles 의 UPDATE 권한까지
-- 회수해야 하는데, 그것이 이 변경에서 닉네임·프로필 사진 수정을 깨뜨릴 수 있는
-- 유일한 위험이다. 얻는 것 없이 위험만 진다. 결제를 붙일 때 그 마이그레이션에서
-- private.group_create_limit() 과 함께 만들면 된다.
--
-- ── 소급 적용하지 않는다 ───────────────────────────────────
--
-- 이미 5개를 넘긴 사람의 그룹을 지우지 않는다. 더 만들지 못할 뿐이다.
-- ============================================================


-- ── 1. created_by 잠그기 ────────────────────────────────────
--
-- RLS 는 행 단위라 "이름과 사진만 고치게" 를 강제하지 못한다. 앱이 groups 를
-- UPDATE 하는 곳은 셋뿐이고 전부 아래 세 컬럼이다
-- (src/stores/groupStore.ts 의 updateGroup · updateGroupImage · removeGroupImage).
-- invite_code 를 바꾸는 rotate_invite_code() 는 security definer 라 무관하다.
--
-- ※ 앞으로 groups 에 앱이 수정할 컬럼을 추가하면 이 grant 도 같이 늘려야 한다.
revoke update on public.groups from anon, authenticated;
grant  update (name, description, image_url) on public.groups to authenticated;


-- ── 2. 상한값은 한 곳에서만 ────────────────────────────────
--
-- 트리거와 앱 조회 창구가 같은 값을 본다. 숫자가 둘로 갈리면 화면은
-- "5개 중 4개" 라는데 서버는 거절하는 상태가 생긴다.
--
-- p_user_id 는 지금 쓰지 않는다. 요금제가 붙을 때 이 함수만 갈아끼우면
-- 호출부(트리거 · my_group_quota)를 안 고쳐도 되도록 미리 받아 둔다.
create or replace function private.group_create_limit(p_user_id uuid)
returns int
language sql
immutable
set search_path = private
as $$
  select 5;
$$;

-- 내부 헬퍼. private.consume_rate_limit 과 같은 취급이다.
-- PUBLIC 부터 회수해야 한다 — anon·authenticated 는 PUBLIC 의 멤버라서
-- 그쪽에서만 회수하면 아무 효과가 없다 (20260811055646 이 짚은 함정).
revoke execute on function private.group_create_limit(uuid)
  from public, anon, authenticated;


-- ── 3. 판정 ─────────────────────────────────────────────────
--
-- security definer 여야 한다. invoker 로 두면 "groups: 멤버만 조회" 때문에
-- **내가 만들고 나간 그룹이 세어지지 않는다.** 그게 이 상한의 핵심 조건이다.
create or replace function public.enforce_group_create_limit()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_limit int;
  v_used  int;
begin
  -- 서버 쪽 경로는 세지 않는다: service_role · 마이그레이션 · docs/seed-dev.sql ·
  -- pg_cron. 이들은 request.jwt.claims 가 없어 auth.uid() 가 null 이다.
  if new.created_by is null or auth.uid() is null then
    return new;
  end if;

  -- UPDATE 는 created_by 가 실제로 옮겨갈 때만 본다.
  -- 위 1번의 컬럼 권한 때문에 authenticated 는 여기까지 오지 못하지만,
  -- 나중에 누가 grant update on public.groups 를 되돌려도 상한이 조용히
  -- 사라지지 않도록 남겨 둔다.
  if tg_op = 'UPDATE' and new.created_by is not distinct from old.created_by then
    return new;
  end if;

  -- 「만들기」 를 연타해도 넘지 못하게, 세기 전에 잠근다. READ COMMITTED 라
  -- count 와 insert 사이에 남의 커밋이 그대로 보인다 (20260818081404 이
  -- delete_account 에서 겪은 것과 같은 종류의 경합).
  -- 사용자별 잠금이라 서로 다른 사람의 생성은 서로 기다리지 않는다.
  perform pg_advisory_xact_lock(
    hashtext('public.groups.created_by'),
    hashtext(new.created_by::text)
  );

  v_limit := private.group_create_limit(new.created_by);

  -- BEFORE 시점이라 INSERT 중인 행은 아직 여기 없다. UPDATE 중인 행은 아직
  -- old.created_by 를 달고 있으므로 역시 새 주인 몫으로 세어지지 않는다.
  select count(*)::int into v_used
  from public.groups g
  where g.created_by = new.created_by;

  if v_used >= v_limit then
    -- 앱은 error.message 만 본다 (hint·detail 은 사용자에게 닿지 않는다).
    -- errcode 는 P0001 로 둔다 — PostgREST 가 P0* 를 400 으로 매핑해 메시지를
    -- 그대로 내려준다. create_group 이 던지는 다른 예외는 42501(로그인 필요)
    -- 하나뿐이라, 그 RPC 에서 P0001 은 곧 개수 초과다 (앱이 이걸로 분기한다).
    raise exception '그룹은 %개까지 만들 수 있어요. 안 쓰는 그룹을 지우면 다시 만들 수 있어요.', v_limit
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

-- 트리거 전용. 아무도 직접 부를 일이 없다 (touch_updated_at 과 같은 취급).
-- 회수해도 트리거는 정상 발화한다 — 런타임에는 호출자의 EXECUTE 를 보지 않는다.
revoke execute on function public.enforce_group_create_limit()
  from public, anon, authenticated;

-- 기존 트리거는 groups_touch_updated_at (BEFORE UPDATE) 하나뿐이라 INSERT 에서
-- 겹치지 않는다. UPDATE 에서 겹쳐도 서로 NEW 의 다른 컬럼을 본다.
drop trigger if exists groups_enforce_create_limit on public.groups;
create trigger groups_enforce_create_limit
  before insert or update of created_by on public.groups
  for each row execute function public.enforce_group_create_limit();

-- 그룹을 만들 때마다 세므로 인덱스가 필요하다.
-- groups_created_by_fkey 의 on delete set null (탈퇴 시 훑기) 도 함께 빨라진다.
create index if not exists groups_created_by_idx on public.groups (created_by);


-- ── 4. 앱이 개수를 보여줄 창구 ─────────────────────────────
--
-- 앱이 직접 셀 수는 없다. groupStore.fetchGroups 는 group_members 를 타고
-- 오므로 **내가 만들고 나간 그룹이 빠진다.** 서버가 세야 숫자가 맞는다.
--
-- 인자로 사용자를 받지 않는다. auth.uid() 를 쓰므로 남의 개수를 볼 수 없다.
create or replace function public.my_group_quota()
returns table (used int, allowed int)
language sql
security definer
stable
set search_path = public, private
as $$
  select
    (select count(*)::int from public.groups g where g.created_by = auth.uid()),
    private.group_create_limit(auth.uid());
$$;

revoke execute on function public.my_group_quota() from public, anon;
grant  execute on function public.my_group_quota() to authenticated;
