-- ============================================================
-- 그룹을 떠난 사람의 표를 집계에서 뺀다.
--
-- votes.user_id 는 group_members 가 아니라 profiles 를 참조한다. 그래서 그룹에서
-- 나가거나 쫓겨나도 **표는 따라 나가지 않았다.** 20260828061005 로 DELETE 정책에
-- 소속 검증을 넣은 뒤로는 본인이 뺄 수도 없어져서, 떠난 사람의 의사가 남은 사람들의
-- 결정을 계속 좌우하는 상태였다.
--
-- ── 정족수 계산도 같이 맞는다 ──────────────────────────────
--
-- resolve_plan() 은 정족수를 **현재 멤버 수**로 잡는다
-- (20260811054759_resolution.sql:239,246). 그런데 likes 는 votes 에서 오고 거기엔
-- 떠난 사람 표가 섞여 있었다 — 분자와 분모의 모집단이 달랐다.
--
-- 지금은 plurality(정족수 1)만 구현돼 있어 드러나지 않지만, 스키마에 예약만 해 둔
-- majority · unanimous 를 켜는 순간 깨진다: 5명 중 1명이 나가면 정족수가 4인데
-- **나간 사람 1표 + 남은 3명 = 4** 로 「만장일치」가 성립한다. 현재 멤버 한 명은
-- 투표한 적도 없는데. 이 마이그레이션이 두 모집단을 같게 만든다.
--
-- ── 왜 앱이 아니라 트리거인가 ──────────────────────────────
--
-- 사람이 그룹에서 빠지는 길이 넷이다 — 방장의 내보내기 · 본인 나가기 ·
-- 회원 탈퇴(delete_account) · REST 로 group_members 행 직접 삭제(정책이 본인 행은
-- 허용한다). 앱의 kickMember 에만 넣으면 나머지 셋이 샌다.
-- 20260828052901 이 그룹 생성 상한에서 트리거를 택한 것과 같은 이유다.
--
-- security definer 여야 한다. 방장이 **남의** 표를 지우는 것이라 호출자 권한으로는
-- votes 의 "본인 표만 취소" 정책에 막힌다.
--
-- ── 왜 is_plan_open() 이 아닌가 ────────────────────────────
--
-- 직관적으로는 "진행 중인 것만" 이지만 그 함수는 status='open' and closes_at > now()
-- 라서, **결과가 아직 안 정해졌는데도 false 가 되는 경우가 둘** 있다.
--
--   · tie          — 방장이 동점 후보를 고르길 기다리는 중. 결과 미정.
--   · open (마감 지남) — resolve_due_plans 는 매분 돈다. 그 사이가 비어 있다.
--
-- 하필 그 둘이 "떠난 사람 표가 결과를 좌우하는" 자리다. 그래서 기준을
-- **「결과가 아직 안 정해졌는가」** 로 잡고 status in ('open','tie') 를 쓴다.
--
-- ── 확정된 것은 건드리지 않는다 ────────────────────────────
--
-- resolved · no_winner 는 freeze_counts_on_finalize 가 final_likes/final_dislikes 를
-- 박제해 둬서 표를 지워도 표시가 바뀌지 않는다. 그래도 제외하는 것은 **이미 끝난
-- 결정을 소급해 고치지 않는다**는 뜻을 코드에 남기기 위해서다.
--
-- cancelled 는 박제되지 않아 지우면 숫자가 바뀐다. 하지만 아무 결과도 걸려 있지 않은
-- 죽은 정하기라, 사람들이 이미 본 숫자를 굳이 바꿀 이유가 없어 그대로 둔다.
--
-- ── 따라오는 것 ────────────────────────────────────────────
--
-- · votes_touch_plan 이 표 삭제마다 decision_plans.updated_at 을 올린다.
--   decision_plans 는 realtime publication 에 남아 있으므로(20260818081933)
--   **다른 멤버 화면의 집계가 바로 갱신된다.** 앱에서 따로 할 일이 없다.
-- · tie 에서 표가 빠지면 동점 후보 집합이 다시 계산된다. 방장이 고르려던 후보가
--   더 이상 동점이 아니면 resolve_tie_manually 가 거절한다 — 올바른 동작이다.
-- · 그룹 삭제 시 group_members cascade 로 이 트리거가 돌지만 그 정하기들도 함께
--   사라지는 중이라 헛일이다. 데이터가 작고 정확성에 영향이 없어 가드를 두지 않는다.
-- ============================================================

create or replace function public.drop_votes_on_leave()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.votes v
  using public.decision_plans p
  where v.plan_id  = p.id
    and p.group_id = old.group_id
    and v.user_id  = old.user_id
    -- 결과가 아직 안 정해진 것만. is_plan_open() 은 tie 와 「마감 지난 open」을
    -- 놓치므로 쓰지 않는다 (위 머리말 참고).
    and p.status in ('open', 'tie');

  return null;
end;
$$;

-- 트리거 전용. 아무도 직접 부를 일이 없다.
-- PUBLIC 부터 회수해야 anon·authenticated 회수가 유효하다 (20260811055646 의 함정).
revoke execute on function public.drop_votes_on_leave() from public, anon, authenticated;

drop trigger if exists group_members_drop_votes on public.group_members;
create trigger group_members_drop_votes
  after delete on public.group_members
  for each row execute function public.drop_votes_on_leave();
