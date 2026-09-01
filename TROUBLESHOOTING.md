# 트러블슈팅 기록

겪은 에러를 **원인까지 파서** 남기는 기록입니다. "이렇게 했더니 됐다" 가 아니라
"왜 그랬는지" 를 씁니다. 근거(로그 · 라이브러리 코드 · 스펙)를 같이 남겨 주세요.

> 2026-08-17 이전의 **실시간 채널 이름 겹침** 사례는 아직
> **노션 「다정해」 페이지의 🐛 이슈/트러블슈팅 토글**에만 있습니다.
> 이 파일로 옮겨 오는 게 맞지만 아직 안 했습니다.
> (같이 적혀 있던 `JWT issued at future` 는 아래 「토큰 갱신 직후…」 항목이 이어받았습니다.)

---

## iCloud 충돌 사본이 빌드와 마이그레이션을 가로챈 문제

| | |
| --- | --- |
| 발견 | 2026-09-01 · `eas build` 로그에 `paths-project-pbxproj` 경고가 반복돼서 |
| 심각도 | 상 — **빌드가 「성공」한 채로** 낡은 Xcode 프로젝트가 쓰인다. 안 보면 스토어에 올라간 뒤에 안다 |
| 고친 곳 | 파일 삭제뿐 (전부 추적되지 않는 사본) |
| 상태 | 해결. 다만 저장소가 iCloud 안에 있는 한 **다시 생긴다** |

### 1. 증상

```
» ios: paths-project-pbxproj: Found multiple project.pbxproj file paths,
  using "ios/app 2.xcodeproj/project.pbxproj".
  Ignored paths: ["ios/app.xcodeproj/project.pbxproj"]
```

에러가 아니라 경고다. 서명도 되고 빌드도 끝난다. 다만 **진짜 프로젝트가 아닌 것**으로.

### 2. 원인 — iCloud Drive 의 충돌 사본

저장소가 `~/Documents` 아래에 있고 이 폴더는 iCloud Drive 동기화 대상이다. 같은 파일이
두 곳에서 바뀌면 iCloud 는 충돌을 풀지 못하고 **양쪽을 다 남기면서** 한쪽 이름 끝에
` 2` 를 붙인다. `ios/` · `node_modules/` · `.expo/` 처럼 초 단위로 바뀌는 생성물
디렉터리가 동기화 대상이면 이 일이 계속 일어난다.

이때 저장소 전체에 **62개**가 있었다. 시각이 8/23 18:47, 8/31 11:45 · 15:55 · 16:17 로
뭉쳐 있는 게 그 흔적이다.

**Expo 는 여러 개를 찾으면 이름순으로 앞선 것을 고른다.** `app 2` 가 `app` 보다 앞서서
18:02 짜리 낡은 prebuild 결과물이 18:16 짜리 진짜를 밀어냈다. 두 `project.pbxproj` 의
차이 124줄은 전부 **prebuild 가 매번 새로 만드는 UUID** 였다 — 구조는 같고 내용만 낡았다.
그래서 빌드가 조용히 성공한다.

### 3. 더 위험했던 쪽 — 마이그레이션

62개 중 **25개가 `supabase/migrations/` 안**이었다. 사본은 원본과 **같은 버전 번호**를
단다 (`20260828052901_group_create_limit 2.sql`). `supabase db push` 는 이 디렉터리의
모든 `.sql` 을 읽으므로, 원격 `schema_migrations` 와 어긋나 **같은 마이그레이션을 다시
올리려다 깨진다.** CLAUDE.md 의 「마이그레이션 파일명을 바꾸지 마세요」가 경고하는 바로
그 상태다.

`app/` 아래 5개도 있었다. expo-router 는 `app/` 의 모든 파일을 라우트로 만들므로
`/notifications 2` 같은 경로가 실제로 생긴다.

### 4. 지우기 전에 확인한 것

사본을 지우는 일이라 「잃을 것이 없다」를 먼저 증명했다. 파일마다 넷을 봤다:

| 확인 | 결과 |
| --- | --- |
| 원본이 실제로 있나 | 55/55 ✓ |
| 그 원본이 git 에 추적되나 (`git ls-files`) | 55/55 ✓ |
| 내용이 같나 (`cmp` 바이트 단위) | 55/55 ✓ |
| 사본 자체는 git 밖인가 | 55/55 ✓ (전부 `??`) |

세 번째가 핵심이다. 사본 쪽에 더 최신 작업이 있었다면 「다름」으로 떴을 것이다.
`ios/` · `.expo/` 안의 7개는 `.gitignore` 대상이라 `git status` 에 **안 뜬다** —
`find` 로 따로 훑어야 찾았다. 그중 둘은 원본과 달랐지만 둘 다 생성물이라 지워도 됐다.

### 5. 재발 방지

**저장소를 iCloud 밖으로 옮기는 것**이 유일하게 확실한 방법이다 (`~/Developer/…` 등).
디렉터리 이름에 `.nosync` 를 붙이고 심볼릭 링크를 거는 방법은 `ios/` 를 prebuild 가
통째로 다시 만들면서 링크가 날아가므로 쓸 수 없다.

옮기기 전까지는 빌드 전에 한 번 훑는 것으로 버틴다:

```bash
find . -path ./node_modules -prune -o -path ./.git -prune -o -name "* [0-9].*" -print
```

---

## 토큰 갱신 직후 아무 조회나 401 로 튕기던 문제 (PGRST303)

| | |
| --- | --- |
| 발견 | 2026-08-19 · 시뮬레이터를 켜 둔 채 작업하다 홈에서 uncaught rejection 이 떠서 |
| 심각도 | 중 — 데이터는 안 새지만 앱을 오래 켜 두면 아무 화면에서나 무작위로 터진다 |
| 고친 곳 | `src/lib/supabase.ts` · 조회 스토어 3개 · `app/(tabs)/index.tsx` · `app/(tabs)/calendar.tsx` |
| 상태 | 해결 (완화 + 실패 UX. 근본 원인은 서버 쪽 시계라 없앨 수 없음) |

### 1. 증상

```
[Error: Uncaught (in promise, id: 0) Error: 그룹을 불러오지 못했어요]
src/stores/groupStore.ts:76
```

문구만 있고 원인이 없습니다. `groupStore` 가 원본 `error` 를 버리고 한국어 문구만 던졌기
때문에 **앱 로그에는 아무 단서도 없었습니다.** 원인은 서버 로그에서 나왔습니다.

### 2. 원인 — PostgREST 는 `iat` 를 오차 허용 없이 검사한다

원격 `edge_logs` 에서 사고 순간을 그대로 찾았습니다.

```
08:27:52.408  POST /auth/v1/token?grant_type=refresh_token  → 200
              발급된 토큰   payload.issued_at  = 1787128073 = 08:27:53 UTC
                           payload.expires_at = 1787131673 (= iat + 3600)
08:27:53.589  GET  /auth/v1/user                → 200
08:27:53.590  GET  /rest/v1/profiles            → 200
08:27:53.592  GET  /rest/v1/notification_queue  → 200
08:27:53.608  GET  /rest/v1/profiles            → 200
08:27:53.651  GET  /rest/v1/group_members?select=role,groups(*)&user_id=eq.… → 401
              response.headers.proxy_status = "PostgREST; error=PGRST303"
```

Auth 가 토큰에 `iat` 를 찍는 순간과 PostgREST 워커가 그것을 자기 시계와 비교하는 순간이
수백 ms 어긋나면, 갓 발급된 토큰이 그 짧은 동안 **"미래에 발급된 토큰"**
(`PGRST303 · JWT issued at future`) 으로 거부됩니다.

RLS·스키마·임베드 문법은 **전부 무관**합니다. 원격 `pg_policies` 도 확인했습니다 —
`group_members`/`groups` 의 SELECT 는 `security definer` 헬퍼 `is_group_member()` 경유라
재귀도 없습니다.

**로그가 알려 준 것 둘.** 이게 처방을 바꿨습니다.

1. **방아쇠는 로그인이 아니라 `TOKEN_REFRESHED` 였습니다.** 앱을 켜 둔 채 한 시간 뒤
   자동 갱신이 돌 때. 즉 "로그인 직후" 만 막으면 부족합니다.
2. **같은 토큰으로 같은 60ms 안에 나간 5개 요청 중 하나만 401 이었습니다.** 워커
   인스턴스마다 시계가 미세하게 다릅니다. 08-18 로그에서는 `profiles` 와
   `decision_plans` 가 걸렸습니다. **어느 조회가 걸릴지 예측할 수 없습니다.**

### 3. 왜 토큰 수명을 늘리는 게 답이 아닌가

가장 먼저 떠오르는 처방이지만 틀립니다. PGRST303 은 토큰이 **짧아서** 나는 게 아니라
**발급되는 순간**에 납니다.

- 3600초 → 7200초로 늘리면 갱신 횟수가 절반이 되어 주사위를 절반만 굴릴 뿐,
  **한 번의 갱신마다 걸릴 확률은 똑같습니다.** 로그인 직후 첫 발급은 수명과 무관합니다.
- 줄이면 확실히 나빠집니다. 300초면 시간당 갱신이 1회 → 12회, **같은 버그를 12배 자주**
  만납니다.
- 늘리는 데는 이 앱에 구체적인 값이 있습니다. `src/stores/authStore.ts` 의 `deleteAccount`
  주석대로 **탈퇴한 계정의 JWT 는 만료 전까지 형식상 유효**합니다. 수명을 늘리면 그 창이
  그대로 길어집니다. (멤버 내보내기는 무관합니다 — RLS 의 `is_group_member()` 가 요청마다
  실제 DB 행을 다시 보므로 즉시 반영됩니다. **JWT 수명이 여유가 되는 건 계정 삭제뿐입니다.**)

→ **`3600` 유지.** 갱신 시점은 auth-js 가 정합니다 —
`AUTO_REFRESH_TICK_DURATION_MS = 30초` × `AUTO_REFRESH_TICK_THRESHOLD = 3`
(`@supabase/auth-js/dist/module/lib/constants.js:3-10`), 즉 만료 90초 전입니다.

### 4. 해결 — 호출 지점이 아니라 `fetch` 한 곳에서 다시 보낸다

`src/lib/supabase.ts` 에는 원래 `retryOnClockSkew` 헬퍼가 있었고, 주석이
"다른 조회에서도 같은 401 이 보이면 그 호출을 이 헬퍼로 감싸면 된다" 고 안내했습니다.
**로그를 보면 그 처방은 부족합니다** — 스토어의 supabase 호출은 35곳이 넘고, 어느 것이
걸릴지 모르니 반드시 빠뜨리게 됩니다.

그래서 `createClient` 의 `global.fetch` 를 갈아끼웠습니다.

```ts
const fetchRetryingClockSkew: typeof fetch = async (input, init) => {
  const first = await fetch(input, init);
  if (first.status !== 401) return first;
  if (typeof input !== 'string' || !input.includes('/rest/v1/')) return first;
  if (init?.body != null && typeof init.body !== 'string') return first;

  const body = await first.clone().text().catch(() => '');
  if (!body.includes('PGRST303')) return first;

  await new Promise((resolve) => setTimeout(resolve, 1200));
  return fetch(input, init);   // 같은 토큰을 다시 보낸다
};
```

근거로 확인한 것:

| 확인할 것 | 근거 |
| --- | --- |
| 이 fetch 가 PostgREST 를 덮는가 | `supabase-js/dist/index.mjs:666-687` — `auth`·`rest`·`storage`·`functions` 가 전부 `settings.global.fetch` 를 쓴다 |
| 재시도가 **같은 토큰**을 보내는가 | 같은 파일 `:332-354` `fetchWithAuth` 가 **우리 fetch 를 부르기 전에** Authorization 을 확정한다. `init` 재사용 = 같은 토큰 |
| `clone()` 이 본문을 소비하지 않는가 | RN 의 fetch 는 whatwg-fetch 폴리필(`react-native/Libraries/Network/fetch.js:15`)이고 그 `clone`(`whatwg-fetch/dist/fetch.umd.js:491`)은 내부 `_bodyInit` 을 **다시 감싸기만** 한다 |

**같은 토큰을 다시 보내는 게 핵심입니다.** 새로 발급받으면 `iat` 가 또 미래가 됩니다.
우리가 기다리는 건 서버 시계가 그 토큰의 `iat` 를 지나가는 것입니다.

`auth` 요청 오염은 두 겹으로 막았습니다 — `/rest/v1/` URL 가드가 GoTrue·Storage 를 먼저
걸러 내고, 설령 통과해도 `PGRST303` 은 PostgREST 만 내는 코드입니다. 만료된 refresh token 의
401 은 `{"code":"refresh_token_not_found"}` 이라 걸리지 않습니다.

POST 재시도도 안전합니다. PGRST303 은 PostgREST 가 **쿼리를 실행하기 전에** JWT 검사
단계에서 거절하는 것이라 `cast_vote`·`create_group` 을 다시 보내도 이중 실행이 아닙니다.
오히려 투표가 시계 때문에 실패하는 게 더 아픕니다.

`retryOnClockSkew` 는 삭제했습니다. 남겨 두면 이중 재시도(최악 3.6초)가 되고, "새 조회는
이걸로 감싸야 하나?" 하는 판단이 계속 남습니다 — 전역 처리의 요점이 그 판단을 없애는 것입니다.

### 5. 재시도는 완화일 뿐이다 — 그래서 두 가지를 더 했다

**원인이 콘솔에 남게.** 이번에 원인을 못 본 이유가 그것이었습니다. 조회 3곳에서
던지기 직전에 원본을 찍습니다 (`authStore` 에 이미 있던 패턴).

```ts
console.warn('그룹을 불러오지 못했어요', error.code, error.message, error.hint);
```

`hint` 까지 넣은 건 postgrest-js 자신의 주석 권고입니다 — 권한 계열(42501)에서 고칠 SQL 을
그대로 알려 주는데 `message` 만 찍으면 가려집니다.

`{ cause }` 는 쓰지 않았습니다. RN 의 LogBox·Metro 콘솔은 `message` 와 stack 만 찍습니다.
읽어 줄 리포터가 없는 지금은 정보를 남기는 게 아니라 **묻는** 것입니다.

**화면이 거짓말하지 않게.** `app/(tabs)/index.tsx` 의 `void fetchGroups();` 에 catch 가
없어서 uncaught rejection 이 났습니다 (바로 아래 `fetchNotifications()` 에는 있었습니다).
그렇다고 그냥 삼키면 그룹이 있는 사람에게 **"아직 그룹이 없어요"** 를 보여 주게 됩니다 —
지금 증상보다 나쁜 실패 모드입니다. 그래서 `loadFailed` 로 구별하고,
`EmptyState` 에 `action?: ReactNode` 슬롯을 더해 「다시 시도」를 답니다.
`app/(tabs)/calendar.tsx` 도 같은 결함이라 같이 고쳤습니다.

목록이 이미 차 있을 때 새로고침이 실패하면 **조용히 둡니다** — `ListEmptyComponent` 는
목록이 비었을 때만 그려지므로 자연히 그렇게 됩니다.

### ⚠️ 곁다리로 잡은 것 — `getUser()` 가 네트워크 실패를 "그룹 없음" 으로 둔갑시키고 있었다

`fetchGroups` 는 `supabase.auth.getUser()` 로 내 id 를 얻고 있었습니다. 이건 `/auth/v1/user`
**네트워크 왕복**이고(위 로그의 `08:27:53.589` 가 이것), 홈 탭에 포커스될 때마다 나갑니다.
그런데 실패하면 `error` 는 버려지고 `user: null` 이 되어 **에러 없이 빈 목록**이 됩니다.
세션은 `authStore` 가 이미 들고 있으므로 그걸 씁니다.

```ts
const userId = useAuthStore.getState().session?.user.id;
```

신원은 어차피 RLS 가 서버에서 다시 판정하므로 이 id 는 필터 용도일 뿐입니다.
나머지 `getUser()` 7곳은 전부 사용자 동작에 붙은 쓰기 경로라 그대로 뒀습니다.

### 6. 전역 안전망을 안 넣은 이유

- **expo-router 의 `ErrorBoundary` 는 이 버그를 못 잡습니다.** 렌더 예외만 받는 React
  에러 경계라 promise rejection 과 무관합니다.
- **전역 unhandled rejection 핸들러도 불필요합니다.** 콘솔에 뜬
  `Uncaught (in promise, id: 0)` 자체가 **RN 이 이미 갖고 있는 rejection tracker** 의
  출력입니다. 얹으면 개발 중엔 중복 로그, 배포 빌드엔 보낼 곳도 없는 죽은 코드가 됩니다.

진짜 필요한 건 **에러를 삼키지 않는 화면**이었습니다.

### 7. 검증

- `npm run typecheck` ✅
- **미검증**: 실제 PGRST303 재현. 서버 워커 시계가 어긋나야 나는 것이라 마음대로 만들 수
  없습니다. `fetchRetryingClockSkew` 안에 "첫 요청은 무조건 401 + `{"code":"PGRST303"}` 인
  척한다" 를 임시로 넣어 ① 1.2초 뒤 재시도 ② 두 번째 응답으로 화면이 채워짐
  ③ uncaught 안 뜸 을 확인하고 되돌리는 방법이 있습니다.
- **미검증**: 실패 UI. 비행기 모드로 홈·캘린더를 열어 🌧️ 안내와 「다시 시도」가 나오는지,
  목록이 이미 있을 때는 조용히 지나가는지, 틀린 비밀번호 로그인이 1.2초 늦어지지 않는지.
- 목업 모드에서는 `activeFixtures()` 가드가 supabase 를 아예 안 타므로 **끄고** 봐야 합니다.

### 8. 감수한 비용

| 비용 | 설명 |
| --- | --- |
| 401 마다 본문 1회 읽기 | 401 일 때만, 그것도 `/rest/v1/` 요청만. clone 은 문자열 재포장이라 사실상 공짜 |
| `/rest/v1/` 문자열 검사 | URL 모양에 기댄다. supabase-js 가 `new URL('rest/v1', baseUrl)` 로 만들지만(`dist/index.mjs:680`) 메이저 업그레이드 때 확인할 지점 |
| 최악 1.2초 지연 | 회복 불가능한 401 도 한 번은 기다린다. 2회로 늘리지 않은 이유 — 그다음은 사람이 누르는 「다시 시도」가 받는다 |
| 완화일 뿐 | 워커 시계가 1.2초 넘게 밀리면 여전히 실패한다. 그래서 5절의 로그·UX 가 필수다 |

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

---

## Apple 로그인이 인증까지 성공한 뒤 애플에게 거절당하는 문제 (해결)

> **원인은 「애플 인증 서버 전파」였습니다** — 아래 §4 의 남은 후보 1번.
> 8-28 에 App ID 의 capability 를 켠 뒤 **아무것도 바꾸지 않았는데 다음 날 성공**했습니다.
> 원격 `auth.identities` 의 apple 행이 `2026-08-29 05:39:40+00` 에 생긴 것이 첫 성공 시각입니다.
>
> **그래서 §3 「제거된 후보」는 전부 정말로 무관했습니다.** 표를 그대로 남겨 둡니다 —
> 같은 증상을 만난 사람이 같은 곳을 다시 파지 않게 하는 것이 이 절의 값입니다.
> **고칠 게 없는데 두 시간을 파는 것이 이 버그의 진짜 비용이고, 처방은 「하루 기다린다」입니다.**

### 1. 증상

로그인 화면 → 「Apple로 계속하기」 → 시트 정상 표시 → 이메일 공유 선택 → 계속 →
**Face ID 성공** → 시트 안에서 **"가입을 완료할 수 없습니다"**.

```
WARN [apple] signInAsync 실패 ERR_REQUEST_CANCELED
     RequestCanceledException: The user canceled the authorization attempt
     (at ExpoAppleAuthentication/AppleAuthenticationExceptions.swift:63)
```

### 2. 첫 번째 함정 — 애플은 서버 실패를 「취소」로 보고한다

취소한 적이 없는데 `ERR_REQUEST_CANCELED` 가 옵니다. **Sign in with Apple 이
애플 서버 쪽에서 실패하면 iOS 가 이 코드로 돌려주는 알려진 동작**입니다.

그런데 `signInWithApple` 은 취소를 조용히 넘기게 돼 있었습니다(카카오
`access_denied` 와 같은 처리).

```ts
if (failure.code === 'ERR_REQUEST_CANCELED') return;   // ← 실패도 여기로 빠졌다
```

그래서 **화면에 아무 문구도 안 뜨고**, "버튼을 눌렀는데 아무 일도 안 일어남" 으로만
보였습니다. 원인을 찾는 데 이게 가장 오래 걸렸습니다.

> **판단 필요**: 이 동작을 유지할지. 애플이 진짜 취소와 서버 실패를 같은 코드로
> 보내므로 구분할 방법이 없습니다. 조용히 넘기면 진짜 장애가 사용자에게 안 보이고,
> 문구를 띄우면 정상적인 취소에도 에러가 뜹니다.

### 3. 제거된 후보 — **다시 확인하지 마세요**

전부 증거와 함께 확인했습니다.

| 후보 | 판정 | 근거 |
| --- | --- | --- |
| 엔타이틀먼트 누락 | ❌ 아님 | **설치된 서명 바이너리**에 `com.apple.developer.applesignin = ['Default']` (`codesign -d --entitlements`) |
| 번들 ID 불일치 | ❌ 아님 | `CFBundleIdentifier = com.dajeonghae.app`, `application-identifier = M5W68K8GMP.com.dajeonghae.app` |
| 프로비저닝 프로파일 | ❌ 아님 | `iOS Team Provisioning Profile: com.dajeonghae.app` 안에 `applesignin` 포함 (plist 파싱) |
| App ID capability 미설정 | ❌ 아님 | 포털에서 Sign in with Apple 체크 + **Enable as a primary App ID** 확인 |
| Supabase 프로바이더 꺼짐 | ❌ 아님 | `GET /auth/v1/settings` → `"apple": true` |
| Apple ID 2단계 인증 | ❌ 아님 | Developer Program 가입 요건이라 필연적으로 켜져 있음 |
| 기기 개발자 모드 | ❌ 아님 | 켠 뒤 빌드·설치·실행 정상 |
| **nonce** | ❌ 아님 | 해시를 애플에 · 원본을 Supabase 에 주는 Firebase 방식을 썼다가 **양쪽에서 제거**했으나 **결과 동일**. 현재 코드는 Supabase 공식 예제와 같은 형태(nonce 없음) |
| 기기 재시동 | ❌ 아님 | 해봤으나 동일 |

### 4. 원인 — 애플 인증 서버 전파 (확정)

1. ✅ **애플 인증 서버 전파** — **이것이었습니다.** App ID 에 capability 를 켠 지 두 시간
   남짓이었고, 증상(시트 정상 · 인증 정상 · **마지막에만** 거절)이 이 모습과 정확히
   맞았습니다. 코드도 콘솔도 더 건드리지 않은 채 다음 날 성공했습니다.
   **전파에 얼마나 걸리는지는 애플이 공표하지 않습니다.** 이 사례는 하루 안쪽이었습니다.
2. ~~**Apple ID 계정 쪽**~~ — 갈라볼 필요가 없어졌습니다. 계정을 하나 더 만들지 마세요.
3. ~~**Xcode 의 capability 목록**~~ — Expo config 플러그인이 `app.entitlements` 에 직접
   써넣어서 Xcode 의 Signing & Capabilities 에는 행이 안 보이는데, **그 상태 그대로
   성공**했습니다. `+ Capability` 로 명시 추가할 필요 없습니다.

> **다음에 이 증상을 만나면**: §3 을 한 번 훑어 설정이 맞는지만 확인하고, 맞으면
> **더 파지 말고 하루 두고 다시 해 보세요.** 그 사이에 설정을 이리저리 바꾸면
> 무엇이 풀었는지 알 수 없게 되고, 멀쩡한 설정을 망가뜨릴 위험만 집니다.

### 5. 곁다리로 배운 것 (환경 함정 셋)

이번에 실제로 시간을 잡아먹은 것들입니다.

1. **`ios/` 가 이미 있으면 `expo run:ios` 가 prebuild 를 건너뜁니다.**
   `app.json` 에 `usesAppleSignIn` 과 플러그인을 넣어도 네이티브에 반영되지 않습니다.
   네이티브 모듈은 autolinking 으로 들어가 로그는 찍히는데 **엔타이틀먼트만 빠져서**
   `AKAuthenticationError -7026` / `AuthorizationError 1000` 이 납니다.
   → `npx expo prebuild -p ios --clean` (이 저장소는 `ios/` 가 gitignore 라 안전)
2. **Xcode 에 Apple 계정을 추가해도 인증서는 안 생깁니다.**
   `security find-identity -v -p codesigning` 가 0개면 `run:ios` 가
   `No code signing certificates are available` 로 멈춥니다.
   Signing & Capabilities 에서 자동 서명을 켜면 인증서·기기 등록·프로파일이 한 번에 만들어집니다.
3. **`xcrun xctrace list devices` 의 `== Devices ==` 첫 줄은 호스트 맥입니다.**
   맥 이름을 연결된 아이폰으로 착각하기 쉽습니다 (`scutil --get ComputerName` 으로 확인).
4. **iOS 16+ 는 기기에서 개발자 모드를 켜야 합니다** —
   설정 → 개인정보 보호 및 보안 → 개발자 모드 → 켜기 → 재시동.
   안 켜면 `Timed out waiting for all destinations…` 로 끝납니다.

### 6. 진단용 코드 — 되돌렸습니다 (2026-08-31)

`src/stores/authStore.ts` 의 `signInWithApple` 이 진단하는 동안 **에러 코드를 화면에
그대로 노출**하고 있었습니다. 사용자에게 보일 문구가 아니라 `TODO(진단용)` 으로
표시해 뒀던 것이고, 원인이 풀렸으므로 셋 다 원래 문구로 되돌렸습니다.

| 진단용 (지웠음) | 지금 |
| --- | --- |
| `` `[애플] ${code} / ${message}` `` | `'Apple 로그인을 마치지 못했어요. 잠시 후 다시 시도해 주세요.'` |
| `` `[수파베이스] ${status} / ${code} / ${message}` `` | `describeAuthError(error.message, 'Apple')` |
| `'[애플] identityToken 이 비어 있음'` | `'로그인 정보를 받지 못했어요. 다시 시도해 주세요.'` |

`console.warn` 두 줄은 **남겼습니다** — 릴리스 빌드에서는
`babel-plugin-transform-remove-console` 이 지우고, 개발 중에는 §2 의 함정(애플이 서버
실패를 「취소」로 보고한다) 때문에 이것이 유일한 단서입니다.

### 7. 검증 결과 (2026-08-31, 실기기)

**닉네임에 실제 이름이 들어옵니다 — `adoptAppleName()` 정상.** 애플은 이름을 **최초
승인 때 한 번만** 주고 ID 토큰에는 이름 클레임이 아예 없어, 그 한 번을 놓치면
**애플 가입자가 전원 「친구」**가 되는 자리였습니다.

원격에서 확인한 것:

| 확인 | 결과 |
| --- | --- |
| Apple identity 에 이름 클레임 | **없음** (`identity_data` 에 `name`·`full_name` 둘 다 부재) — 문서대로 |
| 그런데 `profiles.nickname` | 실제 이름. 폴백 `'친구'` 가 **아님** → `adoptAppleName()` 이 채운 것 |

다시 보려면: iPhone 설정 → Apple 계정 → 로그인 및 보안 → 「Apple로 로그인」 →
다정해 → **사용 중단** 후 재로그인.

### 8. 곁다리로 알게 된 것 — Apple 과 카카오가 한 계정으로 합쳐집니다

같은 사람이 Apple 로 가입한 뒤(05:39:40) 카카오로 로그인하자(05:42:57)
**새 계정이 생기지 않고 같은 `user_id` 에 identity 만 붙었습니다.** 이메일이 같고
그 이메일이 확인된 상태면 Supabase 가 자동으로 묶습니다.

**반대 경우를 알고 있어야 합니다.** Apple 시트에서 「이메일 가리기」를 고르면
`@privaterelay.appleid.com` 주소가 오므로 카카오 이메일과 달라지고, **같은 사람이
두 계정을 갖게 됩니다.** 모임·투표·일정이 갈라져 보이지만 버그가 아니라 이 동작의
결과입니다. 문의가 들어오면 여기를 먼저 보세요.

---

## 시뮬레이터에서 애플 로그인 시트가 뜨자마자 1000 으로 끝나는 문제

| | |
| --- | --- |
| 발견 | 2026-08-29 · 시뮬레이터(iPhone 17 Pro · iOS 26.0)에서 로그인 화면을 만지다 |
| 심각도 | 하 — 앱 버그가 아니라 **검증 환경**의 문제. 실기기에는 없다 |
| 고친 곳 | 없음 (코드 문제가 아님) |
| 상태 | 원인 규명 — 시뮬레이터에 Apple 계정 미로그인 |

### 1. 증상

```
[ExpoModulesCore] 🟠 Apple authorization failed: 작업을 완료할 수 없습니다.
(com.apple.AuthenticationServices.AuthorizationError 오류 1000.)
```

`signInAsync` 가 던지므로 (`src/stores/authStore.ts:200`) **Supabase 까지 가지도 않습니다.**
Client IDs 설정 문제라면 그다음 단계인 `signInWithIdToken` 에서 `Invalid client` 가 났을 겁니다.

`ASAuthorizationError` 코드표 — 1000 `unknown` · 1001 `canceled` · 1002 `invalidResponse` ·
1003 `notHandled` · 1004 `failed` · 1005 `notInteractive`.
**1000 은 애플이 원인을 특정하지 못했을 때 쓰는 포괄값**이라 코드 자체에는 정보가 없습니다.

### 2. ⚠️ 엔타이틀먼트 누락이 아닙니다 — 헛짚기 쉬운 곳

「1000 → 엔타이틀먼트 누락」은 아래 「Apple 로그인이 인증까지 성공한 뒤…」 항목의
**5-1** 에 실제로 있었던 사례라 제일 먼저 의심하게 됩니다. 그래서 이번에도 그렇게 짚었는데
**틀렸습니다.** 확인 방법이 함정이었습니다.

```
$ codesign -d --entitlements - --xml Debug-iphonesimulator/app.app
<plist><dict></dict></plist>          ← 비어 있다! …가 아니라, 여기 있을 리가 없다
```

시뮬레이터 빌드는 애드혹 서명(`Signature=adhoc` · `TeamIdentifier=not set`)이라 실제
엔타이틀먼트가 서명 슬롯에 안 들어갑니다. 대신 Xcode 가 **`-Simulated.xcent`** 라는 별도
블롭을 만들어 바이너리에 심고, 시뮬레이터는 그걸로 판정합니다.

```
$ plutil -p …/app.build/app.app.xcent              → {}            (서명용 · 비어 있는 게 정상)
$ plutil -p …/app.build/app.app-Simulated.xcent    → application-identifier = M5W68K8GMP.com.dajeonghae.app
                                                      aps-environment       = development
                                                      com.apple.developer.applesignin = [Default]
$ strings -a Debug-iphonesimulator/app.app/app | grep -c com.apple.developer.applesignin
2                                                  (plist + DER, 바이너리에 실제로 박혀 있음)
```

→ **엔타이틀먼트는 시뮬레이터 빌드에도 멀쩡히 들어 있습니다.**
`codesign -d --entitlements` 의 빈 결과로 판단하지 마세요. 시뮬레이터에서는
`*-Simulated.xcent` 를 보거나 바이너리를 `strings` 로 훑어야 합니다.

### 3. 원인 — 시뮬레이터에 Apple 계정이 로그인돼 있지 않다

부팅된 시뮬레이터의 계정 DB 를 직접 열어 확인했습니다.

```
$ sqlite3 ~/Library/Developer/CoreSimulator/Devices/85D057B9-…/data/Library/Accounts/Accounts3.sqlite \
    "select a.ZUSERNAME, t.ZIDENTIFIER from ZACCOUNT a join ZACCOUNTTYPE t on a.ZACCOUNTTYPE=t.Z_PK;"

local              | com.apple.account.iTunesStore
                   | com.apple.account.HolidayCalendar
local              | com.apple.account.iTunesStore.sandbox
greenbi0852@naver.com | com.apple.account.IdentityServices
```

**`com.apple.account.AppleAccount`(iCloud) 도 `com.apple.account.AppleID` 도 없습니다.**
남아 있는 넷은 시뮬레이터가 기본으로 만드는 로컬 자리표시자와 Messages 계정뿐입니다.

`ASAuthorizationAppleIDProvider` 는 기기에 로그인된 Apple 계정을 전제로 합니다. 계정이 없으면
띄울 자격증명이 없는데, 애플은 이 상황에 전용 코드를 주지 않고 **1000 으로 뭉뚱그립니다.**
「시트는 떴는데 즉시 실패」가 이 모습입니다.

### 4. 그래서 무엇을 하면 되나

**실기기에서 검증하세요.** 8/28 기기 빌드(`Debug-iphoneos`)는 바이너리 엔타이틀먼트와
`embedded.mobileprovision` **양쪽 모두** `com.apple.developer.applesignin` 을 갖고 있습니다.
기기(`떵오` · iPhone 14 Pro)도 페어링돼 있습니다.

시뮬레이터를 굳이 쓴다면 **설정 → Apple 계정 → 로그인**을 먼저 해야 합니다. 다만 로그인해도
1000 이 계속 나는 사례가 흔해서, **애플 로그인은 시뮬레이터를 신뢰할 만한 검증 수단으로 보지
마세요.** 카카오 로그인은 웹 브라우저 경유라 시뮬레이터에서 멀쩡히 되므로, 이 차이를
「애플만 깨졌다」로 오해하기 쉽습니다.

### 5. 남는 질문

이 항목은 **시트 단계**의 실패입니다. 아래 「Apple 로그인이 인증까지 성공한 뒤 애플에게
거절당하는 문제」는 시트를 통과한 뒤 **마지막에** 거절당하는 별개 증상이고 **아직 미해결**입니다.
실기기로 옮겨 가면 1000 대신 그쪽 증상을 만날 가능성이 있으니, 그 항목의 **4. 남은 후보**부터
읽고 시작하세요.
