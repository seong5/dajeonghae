# 트러블슈팅 기록

겪은 에러를 **원인까지 파서** 남기는 기록입니다. "이렇게 했더니 됐다" 가 아니라
"왜 그랬는지" 를 씁니다. 근거(로그 · 라이브러리 코드 · 스펙)를 같이 남겨 주세요.

> 2026-08-17 이전 사례들(실시간 채널 이름 겹침 · `JWT issued at future`)은
> 지금 **노션 「다정해」 페이지의 🐛 이슈/트러블슈팅 토글**에만 있습니다.
> 이 파일로 옮겨 오는 게 맞지만 아직 안 했습니다.

---

## Realtime DELETE 로 남의 그룹 후보·투표가 새어 나가던 문제

| | |
| --- | --- |
| 발견 | 2026-08-18 · 회원 탈퇴 기능을 붙인 뒤 영향 범위를 점검하다가 |
| 심각도 | 중 — 이름·이메일은 안 나가지만 "모임 멤버만 그 모임 데이터를 본다" 는 약속이 깨짐 |
| 고친 곳 | `20260818081933_realtime_scope.sql` · `src/hooks/useRealtimePlan.ts` |
| 상태 | 해결 |

### 1. 무엇이 문제였나

Supabase 문서가 명시한 한계입니다.

> RLS policies are not applied to DELETE statements, because there is no way for
> Postgres to verify that a user has access to a deleted record.

행이 이미 지워졌으니 그 사람에게 접근 권한이 있었는지 확인할 방법이 없습니다.

| 이벤트 | RLS 적용 | 무엇이 나가나 |
| --- | --- | --- |
| INSERT | ✅ | 새 행 (멤버에게만) |
| UPDATE | ✅ | 새 행 (멤버에게만) |
| **DELETE** | ❌ | **구독한 모두에게** |

여기에 `20260811054835_realtime_cron.sql` 이 세 테이블에 걸어 둔
`replica identity full` 이 겹쳤습니다. `full` 은 "행이 바뀔 때 이전 값도 전부
실어 보내라" 는 설정이라, **삭제된 행이 통째로** 브로드캐스트됩니다.

앱은 `filter: plan_id=eq.<id>` 를 걸지만 **필터는 클라이언트가 정하는 것**입니다.
서버가 강제하지 않습니다. 가입만 한 사람이 필터 없이 구독하면 됩니다.

```js
supabase.channel('leak')
  .on('postgres_changes',
      { event: 'DELETE', schema: 'public', table: 'votes' },   // 필터를 안 검
      (payload) => console.log(payload.old))
  .subscribe();
```

새어 나가던 것:

- `votes` → `{id, option_id, plan_id, user_id, value}` — 누가 어느 후보에 뭘 눌렀는지
- `options` → `{title, memo, place_name, address, lat, lng, …}` — 후보 이름·메모·장소·좌표

### 2. 왜 이 앱에서 특히 문제였나

`20260811054643_rpc.sql` 의 `cast_vote` 를 보면 **투표 취소가 DELETE** 입니다.

```sql
if p_value = 0 then
  delete from public.votes where option_id = p_option_id and user_id = v_uid;
  return;
end if;
```

같은 버튼을 한 번 더 누르면 취소되는 흔한 동작이라 DELETE 가 계속 발생합니다.

**회원 탈퇴를 붙이면서 질이 달라졌습니다.** 그동안은 "투표 취소를 누를 때 한 건"
이었는데, 이제 `votes.user_id` 가 cascade 라 **탈퇴 한 번에 그 사람이 모든
그룹에서 누른 표가 한꺼번에** 쏟아집니다. 한 번의 구독으로 여러 그룹의 투표
성향을 수확할 수 있게 된 것입니다.

### 3. 해결 — 자식 테이블을 브로드캐스트에서 뺀다

핵심 관찰: **`useRealtimePlan` 은 payload 를 한 번도 안 봅니다.** 어떤 이벤트가
오든 `scheduleRefetch()` 로 그냥 다시 읽을 뿐입니다. 그러니 후보·투표 내용을
굳이 내보낼 이유가 없습니다. **"뭔가 바뀌었다" 는 신호만 있으면 됩니다.**

```sql
-- ① 브로드캐스트 대상에서 제거
alter publication supabase_realtime drop table public.options;
alter publication supabase_realtime drop table public.votes;

-- ② 이전 값을 실어 보낼 이유가 없어졌다.
--    decision_plans 는 publication 에 남지만, default 면 DELETE 페이로드가
--    기본키뿐이라 제목·group_id 가 새지 않는다.
alter table public.options        replica identity default;
alter table public.votes          replica identity default;
alter table public.decision_plans replica identity default;

-- ③ 후보·투표가 바뀌면 부모 plan 의 updated_at 만 톡 건드린다
--    → decision_plans UPDATE 이벤트가 나가고, 여기엔 RLS 가 정상 적용된다
create or replace function public.touch_parent_plan() … security definer …
create trigger options_touch_plan after insert or update or delete on public.options …
create trigger votes_touch_plan   after insert or update or delete on public.votes …
```

앱은 구독을 하나로 줄였습니다.

```diff
-  .on('postgres_changes', { event: '*', table: 'options', filter: … }, scheduleRefetch)
-  .on('postgres_changes', { event: '*', table: 'votes',   filter: … }, scheduleRefetch)
   .on('postgres_changes', { event: 'UPDATE', table: 'decision_plans', filter: `id=eq.${planId}` }, scheduleRefetch)
```

### ⚠️ `security definer` 를 빠뜨리면 투표가 조용히 깨진다

`20260811054614_rls.sql` 에 이런 정책이 있습니다.

```sql
create policy "plans: 생성자 또는 방장만 수정"
  on public.decision_plans for update to authenticated
  using (created_by = auth.uid() or public.is_group_owner(group_id));
```

**평범한 멤버가 투표하면** 트리거가 `decision_plans` 를 UPDATE 하려는데 그 멤버에겐
권한이 없어 RLS 에 막히고, **투표 자체가 실패합니다.** `security definer` 는
"함수 소유자 권한으로 실행" 이라 이 문제를 피합니다.

그래서 반드시 **평범한 멤버(방장 아님)로 실제 투표해 보고** 확인해야 합니다.

### 4. 검증 (원격 DB, 테스트 계정으로 실행 후 삭제)

- publication 에 `decision_plans` 만 남음 ✅
- 세 테이블 `relreplident` 가 전부 `d`(default) ✅
- **평범한 멤버로 `cast_vote(…, 1)` → 표 1건 생성, `updated_at` 08:20:51 → 08:21:19** ✅
- 같은 멤버로 `cast_vote(…, 0)`(취소 = DELETE) → 표 0건, `updated_at` 다시 이동 ✅
- 같은 멤버가 후보 INSERT → `updated_at` 08:22:11 로 이동 ✅

**미검증**: 실제 기기 두 대에서 한쪽 투표가 다른 쪽 화면에 반영되는지.
목업 모드에서는 구독이 돌지 않으니 실제 Supabase 연결 상태로 봐야 합니다.
**투표는 반드시 방장이 아닌 멤버로** 해 보세요 — 위 `security definer` 함정은
방장으로 테스트하면 절대 드러나지 않습니다.

그 검증을 앞두고 `subscribe()` 에 상태 콜백을 넣었습니다. 없으면 구독 실패가
통째로 삼켜져서 "왜 안 바뀌지" 로만 나타나고 로그에 아무것도 남지 않습니다.

### 5. 감수한 비용

| 비용 | 설명 |
| --- | --- |
| 쓰기 1회 증가 | 투표할 때마다 `decision_plans` 행도 갱신된다. 동시 접속자가 많으면 그 행이 경합 지점이 되지만 2~20명 규모에선 의미 없다 |
| `updated_at` 의미 희석 | "투표가 마지막으로 수정된 시각" → "누가 뭐라도 건드린 시각". 지금 이 컬럼을 읽는 앱 코드는 없다 |
| cascade 시 트리거 다발 | 모임·정하기를 지우면 딸린 후보·투표마다 트리거가 돈다. 부모가 먼저 사라졌으면 update 가 0행이라 무해하다 |
