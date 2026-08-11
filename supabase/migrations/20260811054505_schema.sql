-- ============================================================
-- 다정해 — 기본 스키마
-- ============================================================

create extension if not exists "pgcrypto";

-- ── 공통: updated_at 자동 갱신 ───────────────────────────────
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ── profiles ────────────────────────────────────────────────
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  nickname    text not null check (char_length(nickname) between 1 and 20),
  avatar_url  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

-- 회원가입 시 프로필 자동 생성
-- (카카오 로그인 메타데이터, 또는 이메일 가입 시 넘긴 options.data 에서 닉네임/아바타 추출)
--
-- nullif(trim(...), '') 로 감싸는 게 중요하다. coalesce 는 NULL 만 건너뛰고 빈 문자열은
-- 그대로 통과시키는데, 그러면 nickname 이 '' 가 되어 아래 profiles 의
-- char_length between 1 and 20 제약에 걸리고 **회원가입 자체가 실패**한다.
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
    nullif(trim(coalesce(
      new.raw_user_meta_data ->> 'avatar_url',
      new.raw_user_meta_data ->> 'picture',
      ''
    )), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── groups ──────────────────────────────────────────────────
-- 헷갈리는 글자(0/O/1/I) 를 뺀 초대코드 생성기
create or replace function public.generate_invite_code()
returns text
language plpgsql
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
  i int;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.groups g where g.invite_code = code);
  end loop;
  return code;
end;
$$;

create table public.groups (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 30),
  description text check (char_length(description) <= 200),
  invite_code text not null unique default public.generate_invite_code(),
  -- 지금은 free 만 사용. 결제 붙일 때 확장할 자리.
  plan        text not null default 'free' check (plan in ('free', 'pro')),
  created_by  uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger groups_touch_updated_at
  before update on public.groups
  for each row execute function public.touch_updated_at();

-- ── group_members ───────────────────────────────────────────
create table public.group_members (
  group_id  uuid not null references public.groups (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  role      text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create index group_members_user_id_idx on public.group_members (user_id);

-- ── decision_plans (투표 = "정하기") ─────────────────────────
create table public.decision_plans (
  id       uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  title    text not null check (char_length(title) between 1 and 60),

  -- 무엇을 정하는가
  kind text not null default 'place'
    check (kind in ('place', 'menu', 'activity', 'datetime')),

  -- 확정 규칙. 지금은 plurality 만 구현, 나머지는 스키마상 예약.
  resolution_rule text not null default 'plurality'
    check (resolution_rule in ('plurality', 'majority', 'unanimous')),

  -- open      : 투표 진행 중
  -- resolved  : 확정 완료 (confirmed_option_id 설정됨)
  -- tie       : 동점이라 자동 확정 못 함 → 방장이 resolve_tie_manually() 로 고른다 (0004)
  -- no_winner : 고를 후보가 아예 없었음  → 확정하지 않고 끝 (0004)
  -- cancelled : 생성자/방장이 취소
  status text not null default 'open'
    check (status in ('open', 'resolved', 'tie', 'no_winner', 'cancelled')),

  closes_at timestamptz not null,

  -- kind <> 'datetime' 일 때 확정 후 만들 일정의 시작 시각.
  -- null 이면 확정만 하고 캘린더 일정은 만들지 않는다 (예: 메뉴만 정하기).
  meet_at          timestamptz,
  duration_minutes int not null default 120 check (duration_minutes between 15 and 1440),

  confirmed_option_id uuid,
  resolved_at         timestamptz,

  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index decision_plans_group_idx on public.decision_plans (group_id, status, closes_at desc);
-- 마감 스캔용 부분 인덱스
create index decision_plans_due_idx on public.decision_plans (closes_at)
  where status = 'open';

create trigger decision_plans_touch_updated_at
  before update on public.decision_plans
  for each row execute function public.touch_updated_at();

-- ── options (후보) ──────────────────────────────────────────
create table public.options (
  id      uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.decision_plans (id) on delete cascade,
  title   text not null check (char_length(title) between 1 and 60),
  memo    text check (char_length(memo) <= 200),

  -- 카카오 로컬 API 로 고른 실제 장소 (직접 입력 후보면 전부 null)
  kakao_place_id text,
  place_name     text,
  address        text,
  road_address   text,
  category_name  text,
  place_url      text,
  phone          text,
  lat            double precision,
  lng            double precision,

  -- kind = 'datetime' 인 plan 의 후보는 시간 자체가 후보가 된다
  starts_at timestamptz,
  ends_at   timestamptz,

  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),

  constraint options_time_range_valid check (
    starts_at is null or ends_at is null or ends_at > starts_at
  ),
  -- votes 가 (option_id, plan_id) 복합 FK 를 걸 수 있도록
  unique (id, plan_id)
);

create index options_plan_idx on public.options (plan_id, created_at);

-- 같은 plan 안에 동일한 카카오 장소를 중복 등록하지 못하게
create unique index options_plan_kakao_place_uniq
  on public.options (plan_id, kakao_place_id)
  where kakao_place_id is not null;

alter table public.decision_plans
  add constraint decision_plans_confirmed_option_fkey
  foreign key (confirmed_option_id) references public.options (id) on delete set null;

-- ── votes ───────────────────────────────────────────────────
create table public.votes (
  id        uuid primary key default gen_random_uuid(),
  option_id uuid not null,
  plan_id   uuid not null,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  -- 1 = 좋아요, -1 = 싫어요
  value     smallint not null check (value in (1, -1)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (option_id, user_id),
  foreign key (option_id, plan_id)
    references public.options (id, plan_id) on delete cascade
);

create index votes_plan_idx on public.votes (plan_id);
create index votes_user_idx on public.votes (user_id);

create trigger votes_touch_updated_at
  before update on public.votes
  for each row execute function public.touch_updated_at();

-- 후보별 집계 뷰 (security_invoker: 호출자의 RLS 를 그대로 적용)
create view public.option_vote_counts
with (security_invoker = true)
as
select
  o.id                                          as option_id,
  o.plan_id                                     as plan_id,
  count(*) filter (where v.value = 1)::int      as likes,
  count(*) filter (where v.value = -1)::int     as dislikes,
  coalesce(sum(v.value), 0)::int                as score
from public.options o
left join public.votes v on v.option_id = o.id
group by o.id, o.plan_id;

-- ── events (캘린더) ─────────────────────────────────────────
create table public.events (
  id       uuid primary key default gen_random_uuid(),
  -- null 이면 개인 일정, 값이 있으면 그룹 일정
  group_id uuid references public.groups (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,

  title         text not null check (char_length(title) between 1 and 60),
  memo          text check (char_length(memo) <= 500),
  location_name text,
  address       text,
  lat           double precision,
  lng           double precision,

  starts_at timestamptz not null,
  ends_at   timestamptz not null,
  all_day   boolean not null default false,

  -- manual   : 사용자가 직접 등록
  -- decision : 투표 확정으로 자동 생성
  source  text not null default 'manual' check (source in ('manual', 'decision')),
  plan_id uuid unique references public.decision_plans (id) on delete cascade,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint events_time_range_valid check (ends_at > starts_at),
  constraint events_decision_needs_plan check (
    (source = 'decision' and plan_id is not null) or
    (source = 'manual'   and plan_id is null)
  )
);

create index events_group_range_idx on public.events (group_id, starts_at, ends_at);
create index events_owner_range_idx  on public.events (owner_id, starts_at, ends_at);

create trigger events_touch_updated_at
  before update on public.events
  for each row execute function public.touch_updated_at();

-- ── push_tokens ─────────────────────────────────────────────
create table public.push_tokens (
  token      text primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  platform   text not null check (platform in ('ios', 'android', 'web')),
  updated_at timestamptz not null default now()
);

create index push_tokens_user_idx on public.push_tokens (user_id);

create trigger push_tokens_touch_updated_at
  before update on public.push_tokens
  for each row execute function public.touch_updated_at();

-- ── notification_queue ──────────────────────────────────────
-- 푸시는 "새 후보 / 마감 임박 / 최종 확정" 세 가지만. 투표마다 보내지 않는다.
-- tie 는 방장 한 사람에게만 가는 "골라주세요" 알림이라 별도 kind 로 둔다.
-- (resolved 로 보내면 아래 유니크 인덱스 때문에 나중의 진짜 확정 알림이 삼켜진다)
create table public.notification_queue (
  id      bigserial primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind    text not null check (kind in ('new_option', 'closing_soon', 'resolved', 'tie')),
  plan_id uuid references public.decision_plans (id) on delete cascade,
  title   text not null,
  body    text not null,
  data    jsonb not null default '{}'::jsonb,
  status  text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  error   text,
  created_at timestamptz not null default now(),
  sent_at    timestamptz
);

create index notification_queue_pending_idx on public.notification_queue (created_at)
  where status = 'pending';

-- 같은 plan 에 대해 같은 종류의 알림을 중복 발송하지 않도록 (new_option 은 제외)
create unique index notification_queue_once_idx
  on public.notification_queue (plan_id, user_id, kind)
  where kind in ('closing_soon', 'resolved', 'tie');
