-- ============================================================
-- 다정해 — 확정(resolution) 로직 + 알림 적재
--
-- 확정 정책 (2026-08-11 결정):
--   ① 마감됐는데 좋아요가 0표  → 싫어요가 가장 적은 후보로 자동 확정
--      (동률이면 먼저 등록된 후보. 후보 자체가 없으면 no_winner)
--      단, plurality 규칙일 때만. majority/unanimous 는 규칙의 의미상 no_winner 유지.
--   ② 최다득표가 동점        → status='tie' 로 두고 방장이 고른다
--      (resolve_tie_manually RPC. 방장이 안 고르면 계속 tie)
--
-- "아무거나 하다가 아무것도 안 정해지는 상황" 을 없애는 게 이 서비스의 목적이라
-- ① 은 사람 손을 빌리지 않고 끝까지 정해준다.
-- ============================================================

-- ── 그룹 멤버에게 알림 적재 ─────────────────────────────────
create or replace function public.enqueue_group_notification(
  p_group_id        uuid,
  p_plan_id         uuid,
  p_kind            text,
  p_title           text,
  p_body            text,
  p_data            jsonb default '{}'::jsonb,
  p_exclude_user_id uuid default null,
  p_only_owner      boolean default false   -- true 면 방장에게만 (동점 알림용)
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.notification_queue (user_id, kind, plan_id, title, body, data)
  select m.user_id, p_kind, p_plan_id, p_title, p_body, p_data
  from public.group_members m
  where m.group_id = p_group_id
    and (p_exclude_user_id is null or m.user_id <> p_exclude_user_id)
    and (not p_only_owner or m.role = 'owner')
  on conflict do nothing;
$$;

-- ── 새 후보 등록 알림 ───────────────────────────────────────
create or replace function public.notify_new_option()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan     public.decision_plans;
  v_nickname text;
begin
  select * into v_plan from public.decision_plans where id = new.plan_id;

  if v_plan.status <> 'open' then
    return new;
  end if;

  select nickname into v_nickname from public.profiles where id = new.created_by;

  perform public.enqueue_group_notification(
    v_plan.group_id,
    v_plan.id,
    'new_option',
    v_plan.title,
    coalesce(v_nickname, '누군가') || '님이 "' || new.title || '"을(를) 후보로 올렸어요',
    jsonb_build_object('planId', v_plan.id, 'groupId', v_plan.group_id, 'optionId', new.id),
    new.created_by   -- 등록한 본인은 제외
  );

  return new;
end;
$$;

create trigger options_notify_new
  after insert on public.options
  for each row execute function public.notify_new_option();

-- ── 마감 임박 알림 (30분 전) ────────────────────────────────
-- notification_queue 의 부분 유니크 인덱스가 중복 발송을 막아준다.
create or replace function public.enqueue_closing_soon(p_window interval default '30 minutes')
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan  public.decision_plans;
  v_count int := 0;
begin
  for v_plan in
    select * from public.decision_plans
    where status = 'open'
      and closes_at > now()
      and closes_at <= now() + p_window
  loop
    perform public.enqueue_group_notification(
      v_plan.group_id,
      v_plan.id,
      'closing_soon',
      '곧 마감돼요 ⏰',
      '"' || v_plan.title || '" 투표가 곧 마감돼요. 아직 안 골랐다면 지금!',
      jsonb_build_object('planId', v_plan.id, 'groupId', v_plan.group_id)
    );
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- ── 후보 하나를 최종 확정 ───────────────────────────────────
-- 확정으로 가는 길이 세 갈래(최다득표 / 싫어요 최소 / 방장 선택)라
-- "플랜 갱신 → 캘린더 일정 생성 → 알림" 을 여기 한 곳에 모았다.
--
-- p_reason: 'top'            최다득표로 확정
--           'least_disliked' 아무도 안 골라서 싫어요 최소 후보로 확정 (정책 ①)
--           'owner_pick'     동점이라 방장이 선택 (정책 ②)
create or replace function public.confirm_plan_option(
  p_plan_id   uuid,
  p_option_id uuid,
  p_reason    text default 'top'
)
returns public.decision_plans
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan      public.decision_plans;
  v_winner    public.options;
  v_starts_at timestamptz;
  v_ends_at   timestamptz;
  v_body      text;
begin
  select * into v_winner from public.options where id = p_option_id and plan_id = p_plan_id;

  if v_winner.id is null then
    raise exception '이 투표의 후보가 아니에요' using errcode = 'P0002';
  end if;

  update public.decision_plans
  set status = 'resolved',
      confirmed_option_id = v_winner.id,
      resolved_at = now()
  where id = p_plan_id
  returning * into v_plan;

  -- ── 확정된 후보를 그룹 일정으로 전환 ──────────────────────
  if v_plan.kind = 'datetime' and v_winner.starts_at is not null then
    v_starts_at := v_winner.starts_at;
    v_ends_at   := coalesce(
      v_winner.ends_at,
      v_winner.starts_at + make_interval(mins => v_plan.duration_minutes)
    );
  elsif v_plan.meet_at is not null then
    v_starts_at := v_plan.meet_at;
    v_ends_at   := v_plan.meet_at + make_interval(mins => v_plan.duration_minutes);
  end if;

  -- 시간을 알 수 없으면(예: 메뉴만 정하는 투표) 일정은 만들지 않는다.
  if v_starts_at is not null then
    insert into public.events (
      group_id, owner_id, title, location_name, address, lat, lng,
      starts_at, ends_at, source, plan_id
    )
    values (
      v_plan.group_id,
      v_plan.created_by,
      v_plan.title,
      coalesce(v_winner.place_name, v_winner.title),
      coalesce(v_winner.road_address, v_winner.address),
      v_winner.lat,
      v_winner.lng,
      v_starts_at,
      v_ends_at,
      'decision',
      v_plan.id
    )
    on conflict (plan_id) do nothing;
  end if;

  v_body := case p_reason
    when 'least_disliked' then
      '"' || v_plan.title || '" 은(는) 고른 사람이 없어서 반대가 가장 적은 '
      || v_winner.title || ' 로 정했어요 🙂'
    when 'owner_pick' then
      '동점이라 방장님이 "' || v_plan.title || '" 을(를) ' || v_winner.title || ' 로 정했어요!'
    else
      '"' || v_plan.title || '" → ' || v_winner.title || ' 로 정해졌어요!'
  end;

  perform public.enqueue_group_notification(
    v_plan.group_id, v_plan.id, 'resolved',
    '다 정해졌어요 🎉',
    v_body,
    jsonb_build_object(
      'planId', v_plan.id,
      'groupId', v_plan.group_id,
      'optionId', v_winner.id,
      'outcome', 'resolved',
      'reason', p_reason
    )
  );

  return v_plan;
end;
$$;

-- ── 마감된 투표 자동 확정 ───────────────────────────────────
create or replace function public.resolve_plan(p_plan_id uuid)
returns public.decision_plans
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan           public.decision_plans;
  v_member_count   int;
  v_total_likes    int;
  v_threshold      int;
  v_max_score      int;
  v_winner_count   int;
  v_winner_id      uuid;
  v_fallback_id    uuid;
begin
  -- 동시에 두 번 확정되는 걸 막기 위해 행 잠금
  select * into v_plan
  from public.decision_plans
  where id = p_plan_id
  for update;

  if v_plan.id is null then
    raise exception '없는 투표예요' using errcode = 'P0002';
  end if;

  if v_plan.status <> 'open' then
    return v_plan;   -- 이미 처리됨. 멱등.
  end if;

  select count(*)::int into v_member_count
  from public.group_members where group_id = v_plan.group_id;

  select coalesce(sum(likes), 0)::int into v_total_likes
  from public.option_vote_counts where plan_id = p_plan_id;

  -- 확정 규칙별 최소 좋아요 수
  v_threshold := case v_plan.resolution_rule
    when 'plurality' then 1                              -- 좋아요 1표라도 있으면 후보
    when 'majority'  then (v_member_count / 2) + 1       -- 과반
    when 'unanimous' then v_member_count                 -- 전원
  end;

  -- ────────────────────────────────────────────────────────
  -- 정책 ①: 아무도 좋아요를 누르지 않은 경우
  --   → 싫어요가 가장 적은 후보로 확정한다. (동률이면 먼저 등록된 후보)
  --   후보 자체가 없으면 정할 게 없으므로 no_winner.
  -- ────────────────────────────────────────────────────────
  if v_total_likes = 0 then
    if v_plan.resolution_rule = 'plurality' then
      select c.option_id into v_fallback_id
      from public.option_vote_counts c
      join public.options o on o.id = c.option_id
      where c.plan_id = p_plan_id
      order by c.dislikes asc, o.created_at asc
      limit 1;

      if v_fallback_id is not null then
        return public.confirm_plan_option(p_plan_id, v_fallback_id, 'least_disliked');
      end if;
    end if;

    -- 후보가 아예 없거나, majority/unanimous 라 자동 구제를 하지 않는 경우
    update public.decision_plans
    set status = 'no_winner', resolved_at = now()
    where id = p_plan_id
    returning * into v_plan;

    perform public.enqueue_group_notification(
      v_plan.group_id, v_plan.id, 'resolved',
      '아직 못 정했어요 🤔',
      '"' || v_plan.title || '" 투표가 마감됐는데 고를 후보가 없었어요.',
      jsonb_build_object('planId', v_plan.id, 'groupId', v_plan.group_id, 'outcome', 'no_winner')
    );

    return v_plan;
  end if;

  -- 규칙을 통과한 후보들 중 최고 점수(좋아요 - 싫어요)
  select max(score) into v_max_score
  from public.option_vote_counts
  where plan_id = p_plan_id and likes >= v_threshold;

  if v_max_score is null then
    -- majority/unanimous 기준을 아무도 못 넘긴 경우.
    -- 규칙 자체가 "이 정도 동의는 있어야 한다" 는 뜻이므로 임의 확정하지 않는다.
    update public.decision_plans
    set status = 'no_winner', resolved_at = now()
    where id = p_plan_id
    returning * into v_plan;

    perform public.enqueue_group_notification(
      v_plan.group_id, v_plan.id, 'resolved',
      '아직 못 정했어요 🤔',
      '"' || v_plan.title || '" 은(는) 확정 기준을 넘긴 후보가 없었어요.',
      jsonb_build_object('planId', v_plan.id, 'groupId', v_plan.group_id, 'outcome', 'no_winner')
    );

    return v_plan;
  end if;

  select count(*)::int into v_winner_count
  from public.option_vote_counts
  where plan_id = p_plan_id and likes >= v_threshold and score = v_max_score;

  -- ────────────────────────────────────────────────────────
  -- 정책 ②: 최고 점수 후보가 여러 개(동점)인 경우
  --   → status='tie' 로 두고 방장이 resolve_tie_manually() 로 고른다.
  --   resolved_at 은 비워 둔다 (아직 안 끝난 상태이므로).
  -- ────────────────────────────────────────────────────────
  if v_winner_count > 1 then
    update public.decision_plans
    set status = 'tie'
    where id = p_plan_id
    returning * into v_plan;

    perform public.enqueue_group_notification(
      v_plan.group_id, v_plan.id, 'tie',
      '동점이에요 ⚖️',
      '"' || v_plan.title || '" 에서 ' || v_winner_count || '개 후보가 동점이에요. 방장님이 골라주세요!',
      jsonb_build_object('planId', v_plan.id, 'groupId', v_plan.group_id, 'outcome', 'tie'),
      null,
      true   -- 방장에게만
    );

    return v_plan;
  end if;

  -- 단독 1위 → 확정
  select option_id into v_winner_id
  from public.option_vote_counts
  where plan_id = p_plan_id and likes >= v_threshold and score = v_max_score
  limit 1;

  return public.confirm_plan_option(p_plan_id, v_winner_id, 'top');
end;
$$;

-- ── 동점일 때 방장이 직접 고르기 (정책 ②) ──────────────────
-- 방장이라도 아무 후보나 고를 수는 없다. 동점 1위 집합 안에서만 고를 수 있다.
create or replace function public.resolve_tie_manually(
  p_plan_id   uuid,
  p_option_id uuid
)
returns public.decision_plans
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan         public.decision_plans;
  v_member_count int;
  v_threshold    int;
  v_max_score    int;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다' using errcode = '42501';
  end if;

  select * into v_plan
  from public.decision_plans
  where id = p_plan_id
  for update;

  if v_plan.id is null then
    raise exception '없는 투표예요' using errcode = 'P0002';
  end if;

  if not public.is_group_owner(v_plan.group_id) then
    raise exception '방장만 고를 수 있어요' using errcode = '42501';
  end if;

  if v_plan.status <> 'tie' then
    raise exception '동점으로 멈춘 투표가 아니에요' using errcode = 'P0002';
  end if;

  select count(*)::int into v_member_count
  from public.group_members where group_id = v_plan.group_id;

  v_threshold := case v_plan.resolution_rule
    when 'plurality' then 1
    when 'majority'  then (v_member_count / 2) + 1
    when 'unanimous' then v_member_count
  end;

  select max(score) into v_max_score
  from public.option_vote_counts
  where plan_id = p_plan_id and likes >= v_threshold;

  if not exists (
    select 1 from public.option_vote_counts
    where plan_id = p_plan_id
      and option_id = p_option_id
      and likes >= v_threshold
      and score = v_max_score
  ) then
    raise exception '동점인 후보 중에서만 고를 수 있어요' using errcode = 'P0001';
  end if;

  return public.confirm_plan_option(p_plan_id, p_option_id, 'owner_pick');
end;
$$;

-- ── 마감된 투표 일괄 확정 (cron 이 매분 호출) ───────────────
create or replace function public.resolve_due_plans()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id    uuid;
  v_count int := 0;
begin
  for v_id in
    select id from public.decision_plans
    where status = 'open' and closes_at <= now()
    order by closes_at
  loop
    begin
      perform public.resolve_plan(v_id);
      v_count := v_count + 1;
    exception when others then
      -- 한 건이 실패해도 나머지는 계속 처리한다
      raise warning 'resolve_plan(%) 실패: %', v_id, sqlerrm;
    end;
  end loop;

  return v_count;
end;
$$;

-- 자동 확정은 서버(cron/service_role)만. 클라이언트가 임의로 마감시킬 수 없게 한다.
revoke execute on function
  public.resolve_plan(uuid),
  public.resolve_due_plans(),
  public.confirm_plan_option(uuid, uuid, text),
  public.enqueue_closing_soon(interval),
  public.enqueue_group_notification(uuid, uuid, text, text, text, jsonb, uuid, boolean)
from public, anon, authenticated;

-- 동점 해소만 방장이 앱에서 직접 호출한다 (함수 안에서 방장 여부를 검사).
revoke execute on function public.resolve_tie_manually(uuid, uuid) from public, anon;
grant  execute on function public.resolve_tie_manually(uuid, uuid) to authenticated;
