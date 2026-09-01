-- 그룹 생성 5개 → 3개, 그룹 인원 상한 10명 신설.
--
-- ── 왜 인원 상한을 두나 ─────────────────────────────────────
--
-- 지금까지 인원은 무제한이었다. 상한을 두는 이유는 성능이 아니라 **제품 성격과
-- 유료 전환 여지**다.
--
-- `groups.plan`(free/pro)이 **그룹에** 붙어 있어서, 나중에 결제를 붙일 때
-- private.group_member_limit(p_group_id) 안에서 그 그룹의 plan 만 보면 끝난다
-- (free 10 / pro 50 같은 식). 그래서 지금은 쓰지 않는 p_group_id 를 미리 받아 둔다 —
-- 호출부(트리거)를 안 고치고 이 함수만 갈아끼우기 위해서다.
--
-- 반대로 **그룹 개수는 결제 지렛대로 쓰기 어렵다.** 사용자 요금제(profiles.plan)가
-- 필요한데 20260828052901_group_create_limit.sql 이 그것을 일부러 안 만들었다
-- (사용자가 자기 등급을 pro 로 UPDATE 하는 것을 막으려면 profiles 의 UPDATE 권한까지
-- 회수해야 하고, 그게 닉네임·프로필 사진 수정을 깨뜨릴 수 있다).
--
-- ── 왜 하필 10인가 ─────────────────────────────────────────
--
-- 상한은 **올리기는 이 함수 한 줄이지만 내리는 것은 사실상 불가능하다.** 아래
-- 「소급 적용하지 않는다」 때문에 이미 넘긴 그룹이 영원히 상한 위에 남고, 무엇보다
-- 쓰던 사람에게서 뺏는 셈이 된다. **지금 정하는 숫자가 곧 미래의 free 티어다.**
--
-- 감수하는 것: 인원은 이 앱의 바이럴 경로다(초대코드로 사람이 는다). 11번째 사람이
-- 못 들어오는 순간이 생기고, 회사 팀·조금 큰 친구모임이 걸린다. 성장보다 「작은 모임
-- 전용」이라는 성격과 유료 전환 여지를 택한 결정이다.
--
-- ── 소급 적용하지 않는다 ───────────────────────────────────
--
-- 이미 넘긴 그룹에서 아무도 내보내지 않는다. 더 들어오지 못할 뿐이다.
-- (적용 시점의 최대 그룹은 3명이라 실제로 걸리는 그룹은 없다.)
-- ============================================================


-- ── 1. 상한값은 각각 한 곳에서만 ───────────────────────────
--
-- 트리거와 앱 조회 창구가 같은 값을 본다. 숫자가 둘로 갈리면 화면은 "3개 중 2개"
-- 라는데 서버는 거절하는 상태가 생긴다 (20260828052901 이 적어 둔 이유).
create or replace function private.group_create_limit(p_user_id uuid)
returns int
language sql
immutable
set search_path = private
as $$
  select 3;
$$;

-- p_group_id 는 지금 쓰지 않는다. groups.plan 을 읽기 시작하면 immutable → stable 로
-- 함께 바꿔야 한다.
create or replace function private.group_member_limit(p_group_id uuid)
returns int
language sql
immutable
set search_path = private
as $$
  select 10;
$$;

-- 내부 헬퍼. PUBLIC 부터 회수해야 한다 — anon·authenticated 는 PUBLIC 의 멤버라서
-- 그쪽에서만 회수하면 아무 효과가 없다 (20260811055646 이 짚은 함정).
revoke execute on function private.group_member_limit(uuid)
  from public, anon, authenticated;


-- ── 2. 판정 ─────────────────────────────────────────────────
--
-- **트리거여야 한다.** join_group_by_code RPC 안에서만 세면 새는 경로가 있다 —
-- "group_members: 방장만 직접 추가" 정책 때문에 방장은 테이블에 직접 INSERT 할 수 있다.
--
-- security definer 여야 한다. "group_members: 같은 그룹 멤버만 조회" 정책 때문에,
-- **아직 멤버가 아닌 사람이 참여하는 순간에는 그 그룹의 멤버를 셀 수 없다.**
-- 그게 이 상한의 핵심 조건이다.
create or replace function public.enforce_group_member_limit()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_limit int;
  v_used  int;
begin
  -- 서버 쪽 경로는 세지 않는다: service_role · 마이그레이션 · docs/seed-dev.sql.
  -- 이들은 request.jwt.claims 가 없어 auth.uid() 가 null 이다.
  if auth.uid() is null then
    return new;
  end if;

  -- UPDATE 는 소속이 실제로 옮겨갈 때만 본다 ("방장만 역할 변경" 정책은 행 단위라
  -- 역할만 바꾸도록 강제하지 못한다. 앱은 이 경로를 쓰지 않지만 열어 두지 않는다).
  if tg_op = 'UPDATE' and new.group_id is not distinct from old.group_id then
    return new;
  end if;

  -- ★ 이미 멤버면 그냥 통과시킨다.
  --   join_group_by_code 의 insert 는 `on conflict (group_id, user_id) do nothing`
  --   인데, BEFORE 트리거는 **그 충돌 판정보다 먼저** 돈다. 이 가드가 없으면
  --   정원이 찬 그룹에서 **기존 멤버가 초대코드를 다시 넣었을 때** 아무것도 바뀌지
  --   않는데도 "정원이 다 찼어요" 가 뜬다.
  if exists (
    select 1 from public.group_members
    where group_id = new.group_id and user_id = new.user_id
  ) then
    return new;
  end if;

  -- 마지막 한 자리에 둘이 동시에 들어오지 못하게, 세기 전에 잠근다. READ COMMITTED 라
  -- count 와 insert 사이에 남의 커밋이 그대로 보인다 (20260818081404 이 delete_account
  -- 에서 겪은 것과 같은 종류의 경합). 그룹별 잠금이라 다른 그룹의 참여는 안 기다린다.
  perform pg_advisory_xact_lock(
    hashtext('public.group_members.group_id'),
    hashtext(new.group_id::text)
  );

  v_limit := private.group_member_limit(new.group_id);

  -- BEFORE 시점이라 INSERT 중인 행은 아직 여기 없다.
  -- group_members 의 PK 가 (group_id, user_id) 라 group_id 로 세는 것은 이미 빠르다 —
  -- 따로 인덱스를 만들지 않는다.
  select count(*)::int into v_used
  from public.group_members m
  where m.group_id = new.group_id;

  if v_used >= v_limit then
    -- errcode 는 P0001. PostgREST 가 P0* 를 400 으로 매핑해 메시지를 그대로 내려주고,
    -- groupStore.joinByCode 가 error.message 를 그대로 보여 준다.
    --
    -- ※ 알아 두어야 할 부작용: 여기서 raise 하면 그 호출이 통째로 롤백되면서
    --   join_group_by_code 가 앞서 태운 시도 횟수 카운터도 되돌아간다
    --   (20260828061341_join_code_limit_no_raise.sql 이 null 을 반환하는 이유).
    --   그래도 감수한다 — 여기까지 왔다는 것은 **이미 유효한 코드를 알고 있다는 뜻**
    --   이라, 브루트포스로 코드를 찾는 것과는 무관하다.
    raise exception '이 모임은 정원(%명)이 다 찼어요.', v_limit
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

-- 트리거 전용. 아무도 직접 부를 일이 없다.
-- 회수해도 트리거는 정상 발화한다 — 런타임에는 호출자의 EXECUTE 를 보지 않는다.
revoke execute on function public.enforce_group_member_limit()
  from public, anon, authenticated;

drop trigger if exists group_members_enforce_limit on public.group_members;
create trigger group_members_enforce_limit
  before insert or update of group_id on public.group_members
  for each row execute function public.enforce_group_member_limit();
