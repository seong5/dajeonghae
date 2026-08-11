-- ============================================================
-- 다정해 — Realtime 구독 대상 + 정기 실행(cron)
--
-- 이 파일은 "있으면 좋지만 없어도 앱은 돌아가는" 것들을 다룬다.
-- pg_cron / pg_net 이 없는 환경(로컬 db reset, 셀프호스팅 등)에서도
-- 마이그레이션 전체가 실패하면 안 되므로 전부 DO 블록으로 감싸고
-- 없으면 warning 만 남기고 넘어간다.
-- ============================================================

-- ── Realtime ────────────────────────────────────────────────
-- 투표/후보가 바뀌면 보고 있는 사람 화면이 바로 갱신되도록.
-- delete 이벤트에서도 이전 행 값을 받으려면 replica identity full 이 필요하다.
alter table public.decision_plans replica identity full;
alter table public.options        replica identity full;
alter table public.votes          replica identity full;

do $$
declare
  v_table text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise warning 'supabase_realtime publication 이 없어 Realtime 등록을 건너뜁니다';
    return;
  end if;

  foreach v_table in array array['decision_plans', 'options', 'votes'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end;
$$;

-- ── 서버 전용 설정 보관함 ───────────────────────────────────
-- pg_net 으로 Edge Function 을 부르려면 프로젝트 URL 과 service role key 가 필요한데
-- 이런 값은 마이그레이션에 적어 커밋할 수 없다. 배포 후 손으로 채워 넣는다.
--   insert into private.runtime_config (key, value) values
--     ('supabase_url', 'https://xxxx.supabase.co'),
--     ('service_role_key', 'eyJ...')
--   on conflict (key) do update set value = excluded.value;
-- 값이 비어 있으면 아래 dispatch 함수는 아무것도 하지 않는다.
create schema if not exists private;

revoke all on schema private from public, anon, authenticated;

create table if not exists private.runtime_config (
  key        text primary key,
  value      text not null,
  updated_at timestamptz not null default now()
);

-- 정책을 하나도 만들지 않는다 = 클라이언트는 접근 불가.
-- (private 스키마는 PostgREST 에 노출되지도 않지만 이중으로 막아 둔다)
alter table private.runtime_config enable row level security;

create or replace function private.get_config(p_key text)
returns text
language sql
security definer
stable
set search_path = private
as $$
  select nullif(value, '') from private.runtime_config where key = p_key;
$$;

-- ── 푸시 발송 트리거 (Edge Function 호출) ───────────────────
-- 큐에 pending 이 있을 때만 dispatch-notifications 를 깨운다.
create or replace function private.dispatch_notifications()
returns void
language plpgsql
security definer
set search_path = private, public
as $$
declare
  v_url text := private.get_config('supabase_url');
  v_key text := private.get_config('service_role_key');
begin
  if v_url is null or v_key is null then
    return;   -- 아직 설정 안 됨. 조용히 넘어간다.
  end if;

  if not exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'net' and p.proname = 'http_post'
  ) then
    raise warning 'pg_net 이 없어 푸시 발송을 건너뜁니다';
    return;
  end if;

  if not exists (select 1 from public.notification_queue where status = 'pending') then
    return;   -- 보낼 게 없으면 호출하지 않는다.
  end if;

  execute
    'select net.http_post(url := $1, headers := $2, body := $3)'
  using
    rtrim(v_url, '/') || '/functions/v1/dispatch-notifications',
    jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_key
    ),
    '{}'::jsonb;
end;
$$;

revoke execute on function
  private.get_config(text),
  private.dispatch_notifications()
from public, anon, authenticated;

-- ── 확장 설치 ───────────────────────────────────────────────
do $$
begin
  create extension if not exists pg_cron;
exception when others then
  raise warning 'pg_cron 설치 실패 (%). 정기 실행은 대시보드에서 켜 주세요.', sqlerrm;
end;
$$;

do $$
begin
  create extension if not exists pg_net with schema extensions;
exception when others then
  begin
    create extension if not exists pg_net;
  exception when others then
    raise warning 'pg_net 설치 실패 (%). 푸시 발송은 수동/외부 스케줄러로 호출해야 합니다.', sqlerrm;
  end;
end;
$$;

-- ── 정기 실행 등록 ──────────────────────────────────────────
-- cron.* 를 직접 참조하면 pg_cron 이 없을 때 파싱 단계에서 깨지므로 전부 동적 실행.
do $$
declare
  v_jobs text[][] := array[
    -- [ 잡 이름, 주기, 실행할 SQL ]
    array['dajeonghae_resolve_due_plans',  '* * * * *',   'select public.resolve_due_plans();'],
    array['dajeonghae_closing_soon',       '*/5 * * * *', 'select public.enqueue_closing_soon();'],
    array['dajeonghae_dispatch_push',      '* * * * *',   'select private.dispatch_notifications();']
  ];
  v_job text[];
begin
  if not exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'cron' and p.proname = 'schedule'
  ) then
    raise warning 'pg_cron 이 없어 정기 실행 등록을 건너뜁니다';
    return;
  end if;

  foreach v_job slice 1 in array v_jobs loop
    -- 재실행해도 중복 등록되지 않게 먼저 지운다
    begin
      execute 'select cron.unschedule($1)' using v_job[1];
    exception when others then
      null;   -- 등록된 적 없으면 그냥 넘어간다
    end;

    execute 'select cron.schedule($1, $2, $3)' using v_job[1], v_job[2], v_job[3];
  end loop;
end;
$$;
