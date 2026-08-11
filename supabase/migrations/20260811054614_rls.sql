-- ============================================================
-- 다정해 — Row Level Security
--
-- 원칙: 그룹 멤버만 그 그룹의 데이터를 본다.
-- 주의: group_members 정책 안에서 group_members 를 직접 조회하면
--       무한 재귀가 난다. 그래서 멤버십 판정은 전부
--       security definer 헬퍼 함수를 거친다.
-- ============================================================

-- ── 멤버십 판정 헬퍼 ────────────────────────────────────────
create or replace function public.is_group_member(p_group_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.group_members
    where group_id = p_group_id and user_id = auth.uid()
  );
$$;

create or replace function public.is_group_owner(p_group_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.group_members
    where group_id = p_group_id and user_id = auth.uid() and role = 'owner'
  );
$$;

-- plan 이 속한 그룹의 멤버인가
create or replace function public.can_access_plan(p_plan_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.decision_plans p
    join public.group_members m on m.group_id = p.group_id
    where p.id = p_plan_id and m.user_id = auth.uid()
  );
$$;

create or replace function public.is_plan_open(p_plan_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.decision_plans
    where id = p_plan_id and status = 'open' and closes_at > now()
  );
$$;

-- 나와 그룹을 하나라도 공유하는 사용자인가 (프로필 조회용)
create or replace function public.shares_group_with(p_user_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.group_members mine
    join public.group_members theirs on theirs.group_id = mine.group_id
    where mine.user_id = auth.uid() and theirs.user_id = p_user_id
  );
$$;

revoke execute on function
  public.is_group_member(uuid),
  public.is_group_owner(uuid),
  public.can_access_plan(uuid),
  public.is_plan_open(uuid),
  public.shares_group_with(uuid)
from public, anon;

grant execute on function
  public.is_group_member(uuid),
  public.is_group_owner(uuid),
  public.can_access_plan(uuid),
  public.is_plan_open(uuid),
  public.shares_group_with(uuid)
to authenticated;

-- ── RLS 활성화 ──────────────────────────────────────────────
alter table public.profiles           enable row level security;
alter table public.groups             enable row level security;
alter table public.group_members      enable row level security;
alter table public.decision_plans     enable row level security;
alter table public.options            enable row level security;
alter table public.votes              enable row level security;
alter table public.events             enable row level security;
alter table public.push_tokens        enable row level security;
alter table public.notification_queue enable row level security;

-- ── profiles ────────────────────────────────────────────────
create policy "profiles: 본인과 같은 그룹 멤버만 조회"
  on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_group_with(id));

create policy "profiles: 본인만 생성"
  on public.profiles for insert to authenticated
  with check (id = auth.uid());

create policy "profiles: 본인만 수정"
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- ── groups ──────────────────────────────────────────────────
-- 초대코드로 찾는 건 join_group_by_code() RPC 가 담당한다.
-- (코드만 아는 비멤버에게 select 를 열어주지 않기 위해)
create policy "groups: 멤버만 조회"
  on public.groups for select to authenticated
  using (public.is_group_member(id));

create policy "groups: 본인 명의로만 생성"
  on public.groups for insert to authenticated
  with check (created_by = auth.uid());

create policy "groups: 방장만 수정"
  on public.groups for update to authenticated
  using (public.is_group_owner(id))
  with check (public.is_group_owner(id));

create policy "groups: 방장만 삭제"
  on public.groups for delete to authenticated
  using (public.is_group_owner(id));

-- ── group_members ───────────────────────────────────────────
create policy "group_members: 같은 그룹 멤버만 조회"
  on public.group_members for select to authenticated
  using (public.is_group_member(group_id));

create policy "group_members: 방장만 직접 추가"
  on public.group_members for insert to authenticated
  with check (public.is_group_owner(group_id));

create policy "group_members: 방장만 역할 변경"
  on public.group_members for update to authenticated
  using (public.is_group_owner(group_id))
  with check (public.is_group_owner(group_id));

create policy "group_members: 본인 탈퇴 또는 방장의 내보내기"
  on public.group_members for delete to authenticated
  using (user_id = auth.uid() or public.is_group_owner(group_id));

-- ── decision_plans ──────────────────────────────────────────
create policy "plans: 그룹 멤버만 조회"
  on public.decision_plans for select to authenticated
  using (public.is_group_member(group_id));

create policy "plans: 그룹 멤버가 생성"
  on public.decision_plans for insert to authenticated
  with check (public.is_group_member(group_id) and created_by = auth.uid());

create policy "plans: 생성자 또는 방장만 수정"
  on public.decision_plans for update to authenticated
  using (created_by = auth.uid() or public.is_group_owner(group_id))
  with check (created_by = auth.uid() or public.is_group_owner(group_id));

create policy "plans: 생성자 또는 방장만 삭제"
  on public.decision_plans for delete to authenticated
  using (created_by = auth.uid() or public.is_group_owner(group_id));

-- ── options ─────────────────────────────────────────────────
create policy "options: 그룹 멤버만 조회"
  on public.options for select to authenticated
  using (public.can_access_plan(plan_id));

create policy "options: 진행 중인 투표에 멤버가 후보 등록"
  on public.options for insert to authenticated
  with check (
    public.can_access_plan(plan_id)
    and created_by = auth.uid()
    and public.is_plan_open(plan_id)
  );

create policy "options: 등록자만 수정 (진행 중일 때만)"
  on public.options for update to authenticated
  using (created_by = auth.uid() and public.is_plan_open(plan_id))
  with check (created_by = auth.uid() and public.is_plan_open(plan_id));

create policy "options: 등록자만 삭제 (진행 중일 때만)"
  on public.options for delete to authenticated
  using (created_by = auth.uid() and public.is_plan_open(plan_id));

-- ── votes ───────────────────────────────────────────────────
create policy "votes: 그룹 멤버만 조회"
  on public.votes for select to authenticated
  using (public.can_access_plan(plan_id));

create policy "votes: 본인 표만 등록 (진행 중일 때만)"
  on public.votes for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.can_access_plan(plan_id)
    and public.is_plan_open(plan_id)
  );

create policy "votes: 본인 표만 변경 (진행 중일 때만)"
  on public.votes for update to authenticated
  using (user_id = auth.uid() and public.is_plan_open(plan_id))
  with check (user_id = auth.uid() and public.is_plan_open(plan_id));

create policy "votes: 본인 표만 취소 (진행 중일 때만)"
  on public.votes for delete to authenticated
  using (user_id = auth.uid() and public.is_plan_open(plan_id));

-- ── events ──────────────────────────────────────────────────
create policy "events: 내 일정 또는 소속 그룹 일정만 조회"
  on public.events for select to authenticated
  using (
    owner_id = auth.uid()
    or (group_id is not null and public.is_group_member(group_id))
  );

create policy "events: 직접 등록은 manual 만"
  on public.events for insert to authenticated
  with check (
    owner_id = auth.uid()
    and source = 'manual'
    and (group_id is null or public.is_group_member(group_id))
  );

create policy "events: 작성자 또는 방장만 수정"
  on public.events for update to authenticated
  using (
    owner_id = auth.uid()
    or (group_id is not null and public.is_group_owner(group_id))
  )
  with check (
    owner_id = auth.uid()
    or (group_id is not null and public.is_group_owner(group_id))
  );

create policy "events: 작성자 또는 방장만 삭제"
  on public.events for delete to authenticated
  using (
    owner_id = auth.uid()
    or (group_id is not null and public.is_group_owner(group_id))
  );

-- ── push_tokens ─────────────────────────────────────────────
create policy "push_tokens: 본인 것만 조회"
  on public.push_tokens for select to authenticated
  using (user_id = auth.uid());

create policy "push_tokens: 본인 것만 등록"
  on public.push_tokens for insert to authenticated
  with check (user_id = auth.uid());

create policy "push_tokens: 본인 것만 갱신"
  on public.push_tokens for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "push_tokens: 본인 것만 삭제"
  on public.push_tokens for delete to authenticated
  using (user_id = auth.uid());

-- ── notification_queue ──────────────────────────────────────
-- 읽기만 허용. 적재/발송은 트리거와 Edge Function(service_role) 몫.
create policy "notifications: 본인 알림만 조회"
  on public.notification_queue for select to authenticated
  using (user_id = auth.uid());
