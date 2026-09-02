-- ============================================================
-- 금칙어.
--
-- App Store 지침 1.2 의 "불쾌한 콘텐츠를 걸러내는 방법" 요건이다.
--
-- ★ 목록을 앱이 아니라 DB 에 두는 이유
--   클라이언트 검증은 우회할 수 있고, 무엇보다 **같은 낱말 목록이 두 곳에 생기면
--   언젠가 한쪽만 고쳐진다.** 「확정 규칙을 앱에서 다시 구현하지 말 것」과 같은
--   원칙이다. 여기 한 곳에만 두면 운영자가 마이그레이션 없이 행만 더할 수 있고,
--   앱에는 금칙어 코드가 한 줄도 없다.
--
-- ★ 여기서 막으려는 것은 「그냥 쓴 말」이지 작정한 우회가 아니다.
--   자모 분리(「ㅅㅂ」)나 특수문자 끼워넣기까지 잡으려 들면 상호명 · 지명 같은
--   멀쩡한 입력이 함께 걸린다. 작정한 쪽은 신고 · 차단 · 운영자 조치가 받는다.
-- ============================================================

create table if not exists private.banned_words (
  word     text primary key,
  added_at timestamptz not null default now()
);

-- runtime_config · rate_limits 와 같은 취급 — 정책을 하나도 만들지 않는 것이
-- 곧 "클라이언트는 접근 불가" 다. 함수는 소유자 권한으로 돌아 RLS 를 지나간다.
alter table private.banned_words enable row level security;

-- 최소 목록. 노골적인 욕설과 혐오 표현만 담는다. 늘릴 때는 상호명 · 지명에
-- 부분 일치로 걸리지 않는지 먼저 확인할 것 (예: 「강간」은 되지만 「간」은 안 된다).
insert into private.banned_words (word) values
  ('시발'), ('씨발'), ('시팔'), ('씹할'), ('개새끼'), ('새꺄'),
  ('병신'), ('븅신'), ('지랄'), ('좆'), ('니미'), ('썅'),
  ('보지년'), ('자지새끼'), ('creampie'), ('sexchat'),
  ('강간'), ('성매매'), ('몸캠'), ('조건만남'),
  ('한남충'), ('한녀충'), ('김치녀'), ('된장녀'), ('틀딱'), ('급식충'),
  ('전라디언'), ('홍어새끼'), ('짱깨'), ('쪽바리'), ('깜둥이')
on conflict do nothing;

-- ── 판정 ────────────────────────────────────────────────────
create or replace function private.contains_banned_word(p_text text)
returns boolean
language sql
stable
set search_path = private
as $$
  select exists (
    select 1 from private.banned_words b
    -- 공백만 지우고 소문자로 맞춘 뒤 부분 일치를 본다. 그 이상은 하지 않는다
    -- (파일 머리말의 두 번째 ★ 참고).
    where position(b.word in lower(regexp_replace(coalesce(p_text, ''), '\s', '', 'g'))) > 0
  );
$$;

revoke execute on function private.contains_banned_word(text) from public, anon, authenticated;

-- ── 트리거 ──────────────────────────────────────────────────
create or replace function public.reject_banned_words()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_col text;
begin
  -- ★ 서버가 만드는 행은 그냥 지나간다.
  --
  --   confirm_plan_option() 이 확정된 후보 제목으로 events 행을 만드는데, 그건
  --   매분 도는 cron(resolve_due_plans) 안이라 auth.uid() 가 null 이다. 여기서
  --   막으면 **낱말을 나중에 추가했을 때 옛 후보의 확정이 통째로 실패하고**
  --   그 트랜잭션 안의 모든 마감이 함께 멈춘다.
  --
  --   enforce_group_member_limit (20260901065303:82) 과 같은 가드다.
  if auth.uid() is null then
    return new;
  end if;

  foreach v_col in array tg_argv loop
    if private.contains_banned_word(to_jsonb(new) ->> v_col) then
      -- ★ P0001 이 아니라 P0002 다.
      --   groupStore.createGroup 이 P0001 을 무조건 「그룹 개수 초과」로 해석해서
      --   (create_group 이 던지는 유일한 P0001 이었다), 같은 코드로 던지면
      --   욕설을 썼는데 "그룹을 3개 다 만들었어요" 라는 엉뚱한 안내가 뜬다.
      raise exception '앗, 여기에는 쓸 수 없는 표현이 있어요. 다른 말로 적어 주실래요?'
        using errcode = 'P0002';
    end if;
  end loop;

  return new;
end;
$$;

revoke execute on function public.reject_banned_words() from public, anon, authenticated;

-- 검사 대상은 **사람이 직접 친 칸만**이다. 카카오에서 가져온 place_name · address ·
-- category_name 은 검사하지 않는다 — 상호명이 걸리면 정상적인 후보 등록이 막힌다.
create trigger options_reject_banned_words
  before insert or update on public.options
  for each row execute function public.reject_banned_words('title', 'memo');

create trigger decision_plans_reject_banned_words
  before insert or update on public.decision_plans
  for each row execute function public.reject_banned_words('title');

create trigger events_reject_banned_words
  before insert or update on public.events
  for each row execute function public.reject_banned_words('title', 'memo', 'location_name');

create trigger groups_reject_banned_words
  before insert or update on public.groups
  for each row execute function public.reject_banned_words('name', 'description');

-- ★ profiles 만 update 다.
--
--   insert 에도 걸면 handle_new_user() 안에서 터진다. 그 함수는 security definer 지만
--   auth.uid() 는 **가입한 본인**이라 null 이 아니고, 카카오에서 받아 온 닉네임이
--   목록에 걸리면 **가입 자체가 조용히 실패한다** (20260811054505_schema.sql:33-36 이
--   빈 문자열로 같은 사고를 낸 기록이 있다). 앱에서 닉네임을 바꾸는 경로는
--   authStore.updateNickname → UPDATE 뿐이라 이걸로 충분하다.
create trigger profiles_reject_banned_words
  before update on public.profiles
  for each row execute function public.reject_banned_words('nickname');
