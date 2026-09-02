-- ============================================================
-- 신고와 차단.
--
-- App Store 지침 1.2 가 요구하는 "불쾌한 콘텐츠를 신고하는 메커니즘" 과
-- "학대하는 이용자를 차단하는 기능" 이다. 심사에서 이 둘이 없다는 지적을
-- 받았다 (2026-09-02, 지침 2.1 Information Needed 로 접수).
--
-- 이 앱에는 공개 피드도 댓글도 DM 도 없다. 신고 대상은 초대코드로 들어온
-- 같은 모임 안에서 서로에게 보이는 것뿐이다 — 후보 · 정하기 · 일정 · 모임 · 사람.
-- 투표(votes)는 대상에서 뺐다. 표는 표현이 아니라 숫자라서, 신고 대상에 넣으면
-- 「내 후보에 싫어요 누른 사람 신고하기」가 되어 기능이 오염된다.
--
-- ★ 「N명이 신고하면 모두에게서 자동 숨김」은 넣지 않는다.
--   2~10명짜리 모임에서 그것은 사실상 「아무나 남의 후보를 지울 수 있다」가 된다.
--   자동 조치 대신 ① 신고자에게 즉시 숨김 ② 방장/정하기 생성자의 삭제
--   ③ 운영자의 24시간 내 조치 로 간다.
-- ============================================================

-- ── reports ─────────────────────────────────────────────────
create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,

  target_type text not null
    check (target_type in ('option', 'plan', 'event', 'group', 'user')),

  -- 대상 행. 타입에 맞는 칸 하나만 찬다. 어느 칸을 채울지는 submit_report() 가
  -- 정하므로 테이블 check 로 강제하지 않는다 — 아래 set null 이 도는 순간
  -- 그런 제약은 깨진다.
  --
  -- ★ on delete cascade 가 아니라 set null 인 것이 이 테이블의 핵심이다.
  --   cascade 면 신고당한 사람이 자기 후보를 지우는 순간 신고 기록까지 함께
  --   사라져, 운영자가 24시간 안에 볼 것이 아무것도 남지 않는다. 신고를 지우는
  --   가장 쉬운 방법이 「신고당한 것을 스스로 지우기」가 되어서는 안 된다.
  option_id      uuid references public.options        (id) on delete set null,
  plan_id        uuid references public.decision_plans (id) on delete set null,
  event_id       uuid references public.events         (id) on delete set null,
  group_id       uuid references public.groups         (id) on delete set null,
  target_user_id uuid references public.profiles       (id) on delete set null,

  -- 신고 당시의 작성자. 위 FK 가 null 이 돼도 "누구를 조치할지" 는 남아야 한다.
  -- 그 사람마저 탈퇴하면 이것도 null 이 되지만, 그때는 조치할 사람이 없다.
  author_id uuid references public.profiles (id) on delete set null,

  reason text not null check (reason in (
    'sexual',      -- 성적인 내용
    'violence',    -- 폭력적이거나 위협적인 내용
    'hate',        -- 혐오 표현
    'harassment',  -- 괴롭힘 · 따돌림
    'spam',        -- 광고 · 스팸
    'privacy',     -- 개인정보 노출
    'other'        -- 그 밖의 문제
  )),
  detail text check (char_length(detail) <= 500),

  -- 신고 시점의 원문. 대상이 지워진 뒤에도 운영자가 무엇을 보고 판단한다.
  snapshot jsonb not null default '{}'::jsonb,

  status text not null default 'pending'
    check (status in ('pending', 'actioned', 'dismissed')),
  handled_at   timestamptz,
  handled_note text,

  created_at timestamptz not null default now()
);

-- 운영자가 매일 여는 쿼리(미처리 신고). notification_queue_pending_idx 와 같은 모양.
create index reports_pending_idx on public.reports (created_at) where status = 'pending';

-- 앱이 "내가 신고해서 가려 둔 것" 을 읽는 경로.
create index reports_reporter_idx on public.reports (reporter_id, target_type);

-- 같은 사람이 같은 대상을 두 번 신고하지 못하게. 대상별 부분 유니크다.
-- (id 가 set null 이 되면 검사에서 빠지는데, 그때는 대상이 이미 없으므로 맞다.)
create unique index reports_once_option_idx on public.reports (reporter_id, option_id)      where option_id      is not null;
create unique index reports_once_plan_idx   on public.reports (reporter_id, plan_id)        where plan_id        is not null;
create unique index reports_once_event_idx  on public.reports (reporter_id, event_id)       where event_id       is not null;
create unique index reports_once_group_idx  on public.reports (reporter_id, group_id)       where group_id       is not null;
create unique index reports_once_user_idx   on public.reports (reporter_id, target_user_id) where target_user_id is not null;

alter table public.reports enable row level security;

-- 내가 낸 신고만 본다. 화면은 이것으로 "이미 신고해서 가려 둔 것" 을 판정한다 —
-- 신고 행 자체가 숨김 목록이라 별도의 hides 테이블을 만들지 않았다.
create policy "reports: 본인이 낸 신고만 조회"
  on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()));

-- INSERT · UPDATE · DELETE 정책을 일부러 만들지 않는다. 쓰기 창구는
-- submit_report() 하나뿐이다. 직접 insert 를 열면
--   (1) 볼 수도 없는 id 를 넣어 존재 여부를 떠보는 오라클이 되고
--   (2) snapshot 과 author_id 를 클라이언트가 지어낼 수 있으며
--   (3) 남용 제한을 걸 자리가 없다.
-- 신고를 지우는 길도 두지 않는다 — 지워지면 24시간 조치의 근거가 사라진다.
--
-- 권한을 명시적으로 적는다. 지금까지 이 저장소는 Supabase 가 프로비저닝 때 걸어 둔
-- 기본 권한에 기대 왔는데(20260828061133 머리말), 그 기본값이 바뀌면 이 테이블은
-- 정책이 멀쩡한데도 permission denied 가 난다. 새 테이블은 스스로 말하게 둔다.
revoke all on public.reports from anon;
revoke all on public.reports from authenticated;
grant select on public.reports to authenticated;


-- ── blocked_users ───────────────────────────────────────────
--
-- ★ 차단은 **표시에만** 영향을 준다. 투표 · 집계 · 확정은 차단을 모른다.
--   option_vote_counts 뷰가 security_invoker = true 라서
--   (20260811054505_schema.sql:231) 데이터 계층에서 가리면 차단한 사람에게만
--   득표가 달라지고, confirmed_option_id 가 안 보이는 행을 가리켜
--   "resolved 인데 확정 후보가 없는" 깨진 플랜이 된다
--   (20260818071220_delete_account.sql 이 이미 같은 실패 모드를 기록해 뒀다).
--   결정은 모두에게 같아야 한다 — 그래서 여기에는 "누가 누구를 가렸다" 만 남는다.
--
-- ★ 한쪽 방향이다. blocked_id = auth.uid() 인 행을 읽을 길을 두지 않으므로
--   차단당한 사실이 상대에게 새지 않는다. 2~10명짜리 모임에서 "누가 나를
--   차단했다" 가 드러나면 차단이 갈등을 줄이는 게 아니라 키운다.
create table public.blocked_users (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,

  -- 차단 목록 화면이 이름을 보여 주려면 필요하다. profiles SELECT 정책이
  -- "같은 그룹"(shares_group_with) 조건이라, 차단한 뒤 그 모임을 나가면
  -- 이름을 못 읽어 목록이 「알 수 없음」 투성이가 된다. 차단을 푸는 화면인데
  -- 누구를 푸는지 모르면 쓸모가 없다.
  nickname_snapshot text,

  created_at timestamptz not null default now(),

  primary key (blocker_id, blocked_id),
  constraint blocked_users_not_self check (blocker_id <> blocked_id)
);

-- 운영자가 "여러 사람에게 차단당한 계정" 을 찾을 때 쓴다.
create index blocked_users_blocked_idx on public.blocked_users (blocked_id);

alter table public.blocked_users enable row level security;

create policy "blocked_users: 내 차단 목록만 조회"
  on public.blocked_users for select to authenticated
  using (blocker_id = (select auth.uid()));

create policy "blocked_users: 본인 명의로만 차단"
  on public.blocked_users for insert to authenticated
  with check (blocker_id = (select auth.uid()) and blocked_id <> (select auth.uid()));

create policy "blocked_users: 본인 차단만 해제"
  on public.blocked_users for delete to authenticated
  using (blocker_id = (select auth.uid()));

-- UPDATE 정책을 만들지 않는다. 차단은 켜고 끄는 것뿐이라 고칠 값이 없다.
-- (nickname_snapshot 을 클라이언트가 넣지만, 그 값을 보는 사람은 넣은 본인뿐이라
--  위조해서 얻을 것이 없다. 그래서 이 테이블만 RPC 없이 직접 쓴다.)
revoke all on public.blocked_users from anon;
revoke all on public.blocked_users from authenticated;
grant select, insert, delete on public.blocked_users to authenticated;


-- ── submit_report() ─────────────────────────────────────────
--
-- delete_account (20260818071220) · transfer_group_ownership (20260813052401) 과
-- 같은 모양이다. security definer 로 정책을 우회하고 권한은 함수 안에서 검사한다.
create or replace function public.submit_report(
  p_target_type text,
  p_target_id   uuid,
  p_reason      text,
  p_detail      text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_uid      uuid := auth.uid();
  v_group    uuid;
  v_author   uuid;
  v_snapshot jsonb;
  v_existing uuid;
  v_id       uuid;
begin
  if v_uid is null then
    raise exception '로그인이 필요해요';
  end if;

  -- 남용 제한. 여기서는 raise 해도 안전하다 — 되돌아가는 것은 "한도를 넘긴
  -- 그 한 번" 뿐이고 카운터는 이미 한도까지 차 있다. join_group_by_code 가
  -- raise 를 못 쓰는 것은(20260828061341) 정상 실패 경로인 "없는 코드" 마다
  -- 롤백이 나서 카운터가 아예 안 쌓였기 때문이라 상황이 다르다.
  if not private.consume_rate_limit('report_hour', v_uid, 20, interval '1 hour') then
    raise exception '신고가 너무 많았어요. 잠시 뒤에 다시 시도해 주세요.'
      using errcode = 'P0001';
  end if;

  -- ── 대상 확인 + 스냅샷 ──
  --
  -- "내가 볼 수 있는 것만 신고할 수 있다" 를 여기서 강제한다. 이것이 없으면
  -- 이 RPC 가 남의 모임 id 존재 여부를 알려 주는 창구가 된다.
  if p_target_type = 'option' then
    select o.created_by, p.group_id,
           jsonb_build_object('title', o.title, 'memo', o.memo, 'place_name', o.place_name)
      into v_author, v_group, v_snapshot
    from public.options o
    join public.decision_plans p on p.id = o.plan_id
    where o.id = p_target_id;

  elsif p_target_type = 'plan' then
    select p.created_by, p.group_id, jsonb_build_object('title', p.title)
      into v_author, v_group, v_snapshot
    from public.decision_plans p
    where p.id = p_target_id;

  elsif p_target_type = 'event' then
    -- 개인 일정(group_id is null)은 남에게 보이지 않으므로 신고 대상이 아니다.
    select e.owner_id, e.group_id,
           jsonb_build_object('title', e.title, 'memo', e.memo, 'location_name', e.location_name)
      into v_author, v_group, v_snapshot
    from public.events e
    where e.id = p_target_id and e.group_id is not null;

  elsif p_target_type = 'group' then
    select g.created_by, g.id,
           jsonb_build_object('name', g.name, 'description', g.description, 'image_url', g.image_url)
      into v_author, v_group, v_snapshot
    from public.groups g
    where g.id = p_target_id;

  elsif p_target_type = 'user' then
    if p_target_id = v_uid then
      raise exception '자기 자신은 신고할 수 없어요' using errcode = 'P0001';
    end if;

    select pr.id, null::uuid,
           jsonb_build_object('nickname', pr.nickname, 'avatar_url', pr.avatar_url)
      into v_author, v_group, v_snapshot
    from public.profiles pr
    where pr.id = p_target_id;

    if v_author is null or not public.shares_group_with(p_target_id) then
      raise exception '신고할 수 없는 대상이에요' using errcode = 'P0001';
    end if;

  else
    raise exception '신고할 수 없는 대상이에요' using errcode = 'P0001';
  end if;

  if p_target_type <> 'user' then
    if v_group is null or not public.is_group_member(v_group) then
      raise exception '신고할 수 없는 대상이에요' using errcode = 'P0001';
    end if;
  end if;

  -- 두 번 신고해도 화면은 같은 결과("가려 뒀어요")를 보여 준다.
  -- 부분 유니크 인덱스가 다섯이라 on conflict 로는 추론이 안 된다 — 먼저 찾는다.
  select id into v_existing
  from public.reports
  where reporter_id = v_uid
    and (option_id      = p_target_id
      or plan_id        = p_target_id
      or event_id       = p_target_id
      or group_id       = p_target_id
      or target_user_id = p_target_id);

  if v_existing is not null then
    return v_existing;
  end if;

  insert into public.reports (
    reporter_id, target_type,
    option_id, plan_id, event_id, group_id, target_user_id,
    author_id, reason, detail, snapshot
  ) values (
    v_uid, p_target_type,
    case when p_target_type = 'option' then p_target_id end,
    case when p_target_type = 'plan'   then p_target_id end,
    case when p_target_type = 'event'  then p_target_id end,
    case when p_target_type = 'group'  then p_target_id end,
    case when p_target_type = 'user'   then p_target_id end,
    v_author, p_reason, nullif(trim(p_detail), ''), v_snapshot
  )
  returning id into v_id;

  return v_id;
end;
$$;

-- PUBLIC 부터 회수해야 한다. anon 은 PUBLIC 의 멤버라 anon 에서만 회수하면
-- 아무 효과가 없다 (20260811055646_harden_functions.sql 이 짚은 함정).
revoke execute on function public.submit_report(text, uuid, text, text) from public, anon;
grant  execute on function public.submit_report(text, uuid, text, text) to authenticated;
