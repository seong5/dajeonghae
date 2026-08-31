-- ============================================================
-- 카카오 장소 검색에 사용자별 사용량 상한을 건다.
--
-- kakao-search 는 "anon key 만으로는 못 부른다" 까지만 막아 두었다. 그 다음이
-- 비어 있었다 — **세션 하나만 있으면 호출이 무제한**이다. 이메일 가입이 열려
-- 있어 계정을 만드는 비용은 사실상 0이다.
--
-- 카카오 로컬 API 의 일일 쿼터(기본 100,000)는 앱 전체가 함께 쓰는 하나의 한도다.
-- 그래서 이것은 데이터가 새는 문제가 아니라 **한 사람이 모든 사용자의 장소 검색을
-- 멈출 수 있는** 문제다. 쿼터가 바닥나면 "어디서 만날지 정하기" 가 통째로 죽고,
-- 반복되면 카카오가 키 자체를 정지시킨다.
--
-- ── 상한값의 근거 ──────────────────────────────────────────
--
-- 검색이 나가는 곳은 add-option.tsx 의 onSubmitEditing 하나뿐이다. 타이핑
-- 자동완성도, 「더 보기」 페이지네이션도 없다 — 사용자가 엔터를 눌러야 한 번 나간다.
-- 장소 하나 고르는 데 보통 3~10회, 아주 열심히 써도 하루 수십 회다.
--
-- 분당 20 · 일당 200 은 정상 이용자가 닿을 수 없는 선이면서, 쿼터를 태우려면
-- 계정이 500개 필요해진다. 분당은 순간 폭주(비용·지연)를 막고, 쿼터를 실제로
-- 지키는 것은 일당 쪽이다.
--
-- ── private 스키마를 재사용하는 이유 ───────────────────────
--
-- 20260811054835_realtime_cron.sql 이 이미 만들어 두었고, "정책을 하나도 만들지
-- 않는다 = 클라이언트는 접근 불가" 라는 의도가 거기 적혀 있다. 카운터는 사용자가
-- 읽을 것도 고칠 것도 아니므로 같은 자리에 둔다.
-- ============================================================

-- ── 카운터 ──────────────────────────────────────────────────
--
-- (bucket, subject) 가 기본키라 **사용자당 버킷당 딱 한 행**이다. 창이 지나면
-- 그 행을 재사용해 1부터 다시 센다. 행이 무한히 쌓이지 않으므로 청소 cron 이
-- 필요 없다.
create table if not exists private.rate_limits (
  bucket       text        not null,
  subject      uuid        not null,
  window_start timestamptz not null default now(),
  hits         int         not null default 0,
  primary key (bucket, subject)
);

-- runtime_config 와 같은 취급 — 정책을 만들지 않는 것이 곧 "아무도 접근 못 함".
-- 함수는 소유자(postgres) 권한으로 돌아 RLS 를 지나간다.
alter table private.rate_limits enable row level security;

-- ── 한 번 쓰고 남았는지 알려준다 ────────────────────────────
--
-- 고정 창(fixed window) 방식이다. 창 경계에서 최대 2배까지 몰릴 수 있지만,
-- 여기서 막으려는 것은 정밀한 트래픽 정형화가 아니라 쿼터 소진이라 충분하다.
--
-- 별칭 rl 을 쓰는 이유: on conflict do update 안에서 **기존 행**을 가리키려면
-- 테이블 이름이나 별칭으로 한정해야 한다. private.rate_limits.window_start 처럼
-- 스키마까지 붙인 형태는 여기서 쓸 수 없다.
create or replace function private.consume_rate_limit(
  p_bucket  text,
  p_subject uuid,
  p_limit   int,
  p_window  interval
)
returns boolean
language plpgsql
security definer
set search_path = private
as $$
declare
  v_hits int;
begin
  insert into private.rate_limits as rl (bucket, subject, window_start, hits)
  values (p_bucket, p_subject, now(), 1)
  on conflict (bucket, subject) do update
    set hits = case
                 when rl.window_start <= now() - p_window then 1
                 else rl.hits + 1
               end,
        window_start = case
                 when rl.window_start <= now() - p_window then now()
                 else rl.window_start
               end
  returning rl.hits into v_hits;

  return v_hits <= p_limit;
end;
$$;

-- ── 앱이 부르는 창구 ────────────────────────────────────────
--
-- 인자로 사용자를 받지 않는다. auth.uid() 를 쓰므로 남의 몫을 대신 태울 수 없다.
--
-- 두 검사를 if 로 나눠 쓴 이유: SQL 의 and 는 **평가 순서를 보장하지 않는다.**
-- `a() and b()` 로 적으면 분당 한도에 걸린 요청이 하루치까지 함께 태울 수 있다.
-- 순서가 중요하므로 명시적으로 끊는다.
create or replace function public.consume_kakao_search_quota()
returns boolean
language plpgsql
security definer
set search_path = private, public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return false;
  end if;

  if not private.consume_rate_limit('kakao_search_min', v_uid, 20, interval '1 minute') then
    return false;
  end if;

  return private.consume_rate_limit('kakao_search_day', v_uid, 200, interval '1 day');
end;
$$;

-- ── 권한 ────────────────────────────────────────────────────
--
-- PUBLIC 부터 회수해야 한다. anon·authenticated 는 PUBLIC 의 멤버라서
-- 그쪽에서만 회수하면 아무 효과가 없다
-- (20260811055646_harden_functions.sql 이 짚은 함정).

-- 내부 헬퍼. 공개 창구를 통해서만 불린다.
revoke execute on function private.consume_rate_limit(text, uuid, int, interval)
  from public, anon, authenticated;

revoke execute on function public.consume_kakao_search_quota() from public, anon;
grant  execute on function public.consume_kakao_search_quota() to authenticated;
