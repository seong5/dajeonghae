# 와이어프레임 → 앱 적용 · 우선순위 플랜

## Context

Claude Design 프로젝트 `bfb40f13`에 **16화면 · 39프레임** 와이어프레임과 `design.md` 명세가 완성됐다. 이제 이걸 실제 앱에 반영하는 순서를 정한다.

와이어프레임 요구사항을 현재 코드·DB와 하나씩 대조한 결과, **일부는 코드만 고치면 되고 일부는 마이그레이션이 선행돼야 한다.** 그 경계가 우선순위를 가른다.

### 대조하며 확인한 것 — design.md 정정 2건

| design.md §7 | 실제 |
| --- | --- |
| ⑤ "마감 임박 기준 미정" | **이미 정의돼 있음.** `src/lib/format.ts:81` `isClosingSoon()` = 30분, `enqueue_closing_soon()` 기본 인자도 30분. 둘이 일치한다 → **할 일 없음** |
| ② "no_winner 두 경우 미구분" | DB는 **본문 문구로는 이미 구분**한다 (`resolution.sql:279` "고를 후보가 없었어요" / `:302` "확정 기준을 넘긴 후보가 없었어요"). 다만 `data.outcome` 이 둘 다 `'no_winner'` 라 **화면이 구분할 수 없다** → `data` 에 사유 필드 추가가 실제 할 일 |

### 새로 찾은 차단 요소 3건

1. **알림함(14)에 읽음 상태가 없다.** `notification_queue.status` 는 `pending|sent|failed` — **발송** 상태지 읽음 상태가 아니다. 와이어프레임의 안 읽음 점·"모두 읽음"은 `read_at` 컬럼 없이는 불가능. RLS도 현재 `select` 만 있어 update 정책도 필요.
2. **방장 넘기기(15a)는 RPC가 필요하다.** RLS 정책(`group_members: 방장만 역할 변경`)은 있지만 승격+강등 2행 업데이트라 원자성이 필요하고, 중간에 방장이 둘이 되는 순간이 생긴다. `groupStore` 에 `updateGroup`·`kickMember`·`transferOwnership` 셋 다 없다.
3. **공유 카드(16)는 의존성이 전무하다.** `react-native-view-shot`·`expo-sharing` 등 캡처/공유 패키지가 `package.json` 에 하나도 없다. 네이티브 모듈이라 **Expo Go 에서 안 될 가능성이 높다** — 지금 개발 방식(Expo Go)을 깨는 유일한 항목이다.

**반대로 좋은 소식**: 14a의 "못 정했어요" 알림 행은 DB 변경이 필요 없다. `kind='resolved'` + `data.outcome='no_winner'` 로 이미 구분되어 적재되고 있다.

---

## 우선순위

싼 것 → 구멍 큰 것 → 의존성 새로 붙는 것 순.

| 단계 | 내용 | DB 변경 | 신규 의존성 | 체감 |
| --- | --- | --- | --- | --- |
| 1 | 투표 화면 정합 ✅ | ~~소~~ **없음** | 없음 | 핵심 루프가 제대로 보임 |
| 2 | 알림함 ✅ | 중 (컬럼+정책+권한) | 없음 | 가장 큰 구멍이 메워짐 |
| 3 | 그룹 설정 · 멤버 관리 | 소 (RPC 1개) | 없음 | 죽은 권한이 살아남 |
| 4 | 온보딩 3장 | 없음 | 없음 | 신규 유입 대비 |
| 5 | 결과 공유 카드 | 없음 | **있음** | 유입 경로, 대신 개발 방식 영향 |

---

## 1단계 · 투표 화면 정합 — ✅ 완료 (2026-08-12)

구현하며 design.md 를 **두 군데 더 정정**했고, 그 결과 **예정했던 마이그레이션이 필요 없어졌다.**

| design.md | 실제 | 결과 |
| --- | --- | --- |
| §6.4 "삭제 아이콘은 등록자·**방장**에게 노출" | `rls.sql:197` 은 **등록자만** 삭제 허용. 방장에게 보여 주면 눌러도 조용히 실패한다 | 기존 코드(`created_by === myId`)가 옳았다. **그대로 둠** |
| §7-2 no_winner 사유 구분 → `data` 에 필드 추가 | `option_vote_counts` 는 `options` **LEFT JOIN** 이라 표 0인 후보도 뷰에 나온다 → `v_fallback_id is null` ⟺ 후보가 아예 없음. 즉 사유는 `options.length` 로 **클라이언트에서 그대로 판별된다** | **마이그레이션 취소.** 원격 DB 무변경 |

> 남은 흠: `resolve_plan()` 의 첫 no_winner 분기는 `majority`/`unanimous` + 좋아요 0표일 때도
> "고를 후보가 없었어요" 를 보낸다(후보가 있어도). 지금 앱은 `resolution_rule` 선택 UI 가 없어
> 전부 `plurality` 라 도달할 수 없는 경로다. 규칙 선택을 열 때 같이 고칠 것.

### 실제로 한 일 — `app/group/[id]/plan/[planId]/index.tsx`

- `StatusBanner` 를 `describeBanner()` 순수 함수 + 얇은 뷰로 분리. 상태 7종의 색·아이콘·문구가 한 곳의 `switch` 에 모였다
- `OptionCard`(variant `vote`/`readonly`/`winner`) / `OptionPickCard`(라디오) 분리, 공통 부분은 `OptionMeta` 로 추출
- `TieBanner` 제거 → 동점 선택을 카드 라디오 + 하단 고정 "이걸로 정할게요" 로 이동. `picked`/`picking` 상태는 화면 최상위로 올림
- `resolved` — 확정 카드를 맨 위 `highlighted` + "최종" 배지 + 확정 일시, 나머지는 "다른 후보들" 로 강등
- `cancelled` — 리스트 전체 `opacity-45`, 문구는 주체 없이 "이 정하기는 취소됐어요"
- `no_winner` — 사유별 보조문 + "다시 만들기" secondary
- 투표 버튼 `h-10` → `h-11`(44), 누른 좋아요 `bg-brand-500`+흰 글자 / 싫어요 `bg-brand-100`+`text-brand-800`
- 삭제 아이콘 `hitSlop` 10 → 14 (16+28 = 44)
- open 외 상태에서 헤더 우측에 `PlanStatusBadge`

**검증**: `npm run typecheck` 통과, `npx expo export --platform ios` 번들 성공.

<details>
<summary>당초 계획 (참고)</summary>



가장 복잡한 화면(`app/group/[id]/plan/[planId]/index.tsx`, 421줄)을 와이어프레임 7상태에 맞춘다. 서비스의 존재 이유가 이 화면이므로 먼저 한다.

**`OptionCard` / `OptionPickCard` 분리** (design.md §7-1)
투표 카드(좋아요·싫어요 2버튼)와 동점 선택 카드(라디오)는 레이아웃이 완전히 다르다. 지금 한 컴포넌트에서 분기하고 있어 조건문이 얽힌다. 파일 안에서 두 컴포넌트로 나눈다.
- `OptionCard` — 제목 / 보조정보 / 등록자 아바타 sm / 삭제 아이콘 / 좋아요·싫어요 각 `flex-1 h-11 rounded-xl`
  - 누른 쪽: 좋아요 `bg-brand-500` 흰 글자, 싫어요 `bg-brand-100` `text-brand-800`
  - 안 누른 쪽: `border border-surface-border` `text-ink-muted`
- `OptionPickCard` — 라디오형. 선택 시 `border-2 border-brand-500`, 동점 1위 아닌 것은 `opacity-40` + 비활성

**`no_winner` 사유 구분** (design.md §7-2)
`supabase/migrations/20260811054759_resolution.sql` 의 두 `enqueue_group_notification` 호출에서 `data` 에 사유를 넣는다:
- `:281` → `'reason', 'no_options'`
- `:304` → `'reason', 'threshold_not_met'`

새 마이그레이션 파일로 `resolve_plan()` 을 `create or replace`. 화면은 이 값으로 배너 보조문을 나눈다:
- `no_options` → "후보가 하나도 없이 마감됐어요"
- `threshold_not_met` → "확정 기준을 넘긴 후보가 없었어요"

**`cancelled` 문구** (design.md §7-3)
~~와이어프레임은 "세오님이 이 정하기를 취소했어요"로 그렸지만 **취소 주체를 저장하지 않는다** — 주체 없는 문구를 권장.~~
**뒤집었다** (2026-08-23, `20260823084707_plan_cancel_meta.sql`). 취소를 되돌릴 수 있게 만들면서 "어디로 되돌릴지"(`cancelled_from`)를 저장할 수밖에 없어졌고, 같은 자리에 `cancelled_by`·`cancelled_at` 을 함께 넣는 값이 사실상 공짜가 됐다. 이제 와이어프레임대로 "준서님이 8월 20일 (수) 오후 3:00에 취소했어요" 로 쓴다. 이름은 화면이 `membersByGroup` 에서 찾아 넘기므로 상세 조회에 조인이 늘지 않고, 취소한 사람이 탈퇴하면 `on delete set null` 로 주체 없는 문구로 돌아간다.

**삭제 아이콘 히트 영역** (design.md §7-6)
17px 아이콘이 44px 최소 터치 영역에 못 미친다. `hitSlop` 또는 패딩으로 확장.

**나머지 상태 마감**
- `resolved` — 확정 카드를 맨 위로 올려 `Card highlighted` + "최종" accent 배지 + 확정 일시. 투표 버튼 제거, 나머지는 "다른 후보들"로 강등. 하단 "결과 공유하기" ghost (5단계까지 비활성 또는 숨김)
- `cancelled` — 리스트 전체 `opacity-45`, 인터랙션 차단

**손대지 않을 것**: 마감 임박 임계값. 이미 30분으로 코드·DB가 일치한다.

</details>

---

## 2단계 · 알림함 — ✅ 완료 (2026-08-12)

**마이그레이션 `20260812062444_notification_read_state.sql`** — 원격 적용 완료, 로컬 파일명도 DB 버전에 맞춰 둠.

계획보다 한 겹 더 좁혔다. `authenticated` 가 **테이블 전체 UPDATE 권한**을 갖고 있어서(Supabase 기본 부여),
RLS 정책만 열면 본인 행의 `status`·`body` 까지 고칠 수 있었다 — 예컨대 `pending → sent` 로 바꿔
**자기 푸시를 삼키는 것**이 가능했다. RLS 는 행 단위라 이걸 막지 못하므로 컬럼 권한으로 좁혔다:

```sql
revoke update on public.notification_queue from anon, authenticated;
grant  update (read_at) on public.notification_queue to authenticated;
```

`service_role` 은 그대로 뒀다 — `dispatch-notifications` 가 `sent`/`failed` 를 찍어야 한다.

**RLS 실증** (임시 행 넣고 역할 전환해 확인, 검증 후 삭제)

| 시도 | 결과 |
| --- | --- |
| 본인이 `read_at` 갱신 | ✅ 됨 |
| 본인이 `status` 갱신 | ❌ `42501 permission denied` |
| 남이 `read_at` 갱신 | ❌ 0행 (RLS) |

### 만든 것

- `src/stores/notificationStore.ts` — `fetchNotifications`/`markRead`/`markAllRead` + `selectUnreadCount`.
  읽음 표시는 **낙관적 갱신 후 실패 시 되돌림** (누르면 바로 화면을 떠나므로 점이 늦게 사라지면 안 된다)
- `app/notifications.tsx` — 종류별 아이콘·색, 안 읽음 행 `bg-brand-50` + 8px 점, 당겨서 새로고침, 빈 상태
- `app/(tabs)/_layout.tsx` — 헤더 우측 종 + 안 읽음 배지(99+ 처리)
- `src/hooks/useNotificationRouting.ts` — 이동 규칙을 `openNotificationTarget()` 으로 빼서
  **푸시 탭과 알림함 탭이 같은 함수를 쓴다** (두 경로가 갈라지면 안 된다)

### 구현하며 걸린 것 2가지

1. **`kind` 만으로는 부족하다.** "정해졌어요" 와 "못 정했어요" 가 둘 다 `kind='resolved'` 로 온다
   (`resolution.sql:278`, `:301`). `data.outcome` 을 봐야 아이콘·색을 나눌 수 있다
2. **supabase-js 는 select 문자열이 한 줄 리터럴이어야 타입을 추론한다.** 가독성 때문에 `+` 로 쪼갰더니
   결과가 통째로 `GenericStringError` 가 됐다. 중첩 select 는 쪼개지 말 것

### 곁다리로 잡은 버그 (1단계에서 넣은 것)

`formatTimeLeft()` 가 이미 "남음" 을 붙여 돌려주는데 배너에서 "남았어요" 를 또 붙여
**"2시간 12분 남음 남았어요"** 가 되고 있었다. `timeLeftAmount()` 를 안쪽 함수로 빼고
`formatTimeLeft`(꼬리표용) / `formatTimeLeftSentence`(문장용) 두 갈래로 나눴다.
알림함용 `formatRelativePast()`(방금·32분 전·어제·지난주)도 같이 넣었다.

**검증**: typecheck 통과, iOS 번들 성공, RLS 3종 실증.
**미검증**: 실제 알림이 쌓인 상태의 화면 — 지금 DB 에 알림이 0건이라 목록·배지를 눈으로 못 봤다.

<details>
<summary>당초 계획 (참고)</summary>

## 2단계 · 알림함 (가장 큰 구멍)

백엔드는 거의 다 있다. 테이블·RLS·발송 함수·라우팅 훅까지 있는데 **읽을 화면만 없다.** 게다가 Expo Go 안드로이드와 시뮬레이터는 푸시 토큰을 못 받으므로(README 기재), 알림함이 있어야 개발 중에도 알림 동작을 눈으로 확인할 수 있다.

**마이그레이션 (신규 파일)**
```sql
alter table public.notification_queue add column read_at timestamptz;
create index notification_queue_unread_idx
  on public.notification_queue (user_id, created_at desc) where read_at is null;
create policy "notification_queue: 본인 것만 읽음 표시"
  on public.notification_queue for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
```
`resolution.sql` 은 손대지 않는다 — `read_at` 은 기본 NULL 이라 기존 적재 경로가 그대로 동작한다.
`src/types/database.ts` 에 `read_at` 추가 (수기 관리 중).

**신규 `src/stores/notificationStore.ts`**
`fetchNotifications` · `markRead(id)` · `markAllRead` · `unreadCount`
그룹명은 `notification_queue` 에 없으므로 `plan_id → decision_plans → groups(name)` 조인으로 가져온다. `plan_id` 는 nullable이니 없을 때 폴백 필요.

**신규 `app/notifications.tsx`**
- 헤더 52 — 뒤로가기 / "알림" / "모두 읽음"(`text-brand-600` 14px)
- 행: 40×40 `rounded-xl` 아이콘 박스 + 그룹명(13 `text-brand-700`) + 본문(15) + 상대 시각(12 `text-ink-subtle`) + 안 읽음 점 8px `bg-brand-500`
- 안 읽음 행 배경 `bg-brand-50`
- 아이콘·색 매핑: `new_option` = + / brand · `closing_soon` = 시계 / brand · `resolved` = 체크 / accent · `tie` = 경고 / brand + "방장" 배지 · `data.outcome='no_winner'` = 물음표 / neutral
- 탭 → `useNotificationRouting.ts` 와 **같은 이동 규칙**을 쓴다. 그 훅의 `openFromData` 를 export 해서 재사용할 것 — 규칙이 두 곳에 갈라지면 안 된다
- 빈 상태 — 종 아이콘 48 `brand-200` / "새 소식이 없어요" / "후보가 올라오거나 마감이 다가오면\n여기로 알려 드릴게요."

**진입점**: `(tabs)/index` 헤더 우측 종 아이콘 + 안 읽음 배지.

</details>

---

## 3단계 · 그룹 설정 · 멤버 관리

RLS에 방장 강퇴·역할 변경 정책이 **이미 있는데 UI가 없어 죽어 있는** 권한을 살린다. 동시에 design.md §7-4(그룹 홈 하단 버튼 2단, 84px 차지)도 여기서 해소된다.

**마이그레이션 (신규 파일)** — `transfer_group_ownership(p_group_id, p_to_user_id)`
`security definer`. 방장 검증 → 대상이 같은 그룹 멤버인지 검증 → 한 트랜잭션에서 승격+강등. `search_path = public` 고정하고 **PUBLIC부터 EXECUTE 회수 후 `authenticated` 에만 부여** — `20260811055646_harden_functions.sql` 에서 잡았던 함정을 반복하지 말 것.

**`src/stores/groupStore.ts` 추가** — `updateGroup(id, {name, description})` · `kickMember(groupId, userId)` · `transferOwnership(groupId, toUserId)`

**신규 `app/group/[id]/settings.tsx`** — 권한 2변주를 한 파일에서
- 방장: 타이틀 "그룹 설정" + 저장 / 이름 Field(카운터 `6 / 30`) / 설명 Field(height 76) / 멤버 행마다 "방장 넘기기" ghost 32 + "내보내기" danger 32 / 하단 "그룹 삭제"
- 멤버: 타이틀 "그룹 정보" / 읽기 전용 카드(이름·설명·초대코드) / 멤버 행에 버튼 없음 / 하단 "그룹 나가기"
- 파괴적 동작 3종(내보내기·방장 넘기기·삭제)은 `Alert` 확인 필수

**`app/group/[id]/index.tsx` 정리** — 하단의 "그룹 나가기"를 제거하고 헤더 우측에 설정 아이콘 추가. 하단이 primary lg 하나로 정리된다.

---

## 4단계 · 온보딩 3장

지금 앱은 로그인 폼으로 바로 시작해 서비스 설명이 어디에도 없다. 다만 **아직 신규 유입이 없으므로** 급하지 않고, 카카오 로그인을 붙일 때 함께 하는 게 자연스럽다.

**신규 `app/(auth)/onboarding.tsx`** — 가로 `FlatList` `pagingEnabled` 3장
1. 문제 — 채팅 말풍선 목업("금요일에 뭐 할까?" / "아무거나~" / "난 다 좋아" / "…" / "그래서 아무것도 안 정해짐") + "아무거나…\n다 좋아…"
2. 해결 — 후보 카드 2개 목업 + "후보 올리고,\n좋아요 싫어요만"
3. 결과 — 확정 카드 → 화살표 → 캘린더 카드(accent) + "정해지면\n캘린더까지"

1·2장에만 우상단 "건너뛰기", 3장은 없음. 하단 점 인디케이터(활성 22×8 `brand-500`, 비활성 8×8 `brand-200`) + 버튼("다음" ×2 → "시작하기").

**표시 여부 저장**: `AsyncStorage` 로컬 플래그. 이미 `@react-native-async-storage/async-storage` 가 설치돼 있어 새 의존성 없음. 서버 저장(`profiles` 컬럼)은 불필요 — 기기별로 한 번 보면 충분하다.
`app/_layout.tsx` 의 `Stack.Protected` 게이트 앞에 분기 추가.

---

## 5단계 · 결과 공유 카드 (마지막 — 개발 방식에 영향)

**먼저 확인할 것**: `react-native-view-shot` 이 Expo SDK 57 + Expo Go 에서 동작하는지. 안 되면 **development build 가 필요해지고, 지금까지의 Expo Go 개발 흐름이 깨진다.** 이 확인 전에는 착수하지 말 것.

**대안 (Expo Go 유지)**: 이미지 없이 `Share.share()` 로 텍스트 + 딥링크만 보낸다. `react-native` 의 `Share` 는 이미 `group/[id]/index.tsx` 에서 초대코드 공유에 쓰고 있어 추가 의존성이 0이다. 카드 이미지는 나중에 EAS 빌드로 넘어갈 때 붙인다. **이쪽을 권장.**

이미지로 갈 경우 — `src/features/share/ResultCard.tsx`, 390×390 정사각, accent(`#12876F`) / brand(`#F4603C`) 두 버전. 그룹명 pill / "이걸로 정했어요" / 결과 42px 800 / 날짜 / 겹친 아바타 + "N명이 정했어요" / "다**정**해" 워드마크.
진입점은 1단계에서 만들어 둔 `resolved` 화면 하단 "결과 공유하기".

---

## 검증

각 단계 끝에:
1. `npm run typecheck`
2. `npm start` 로 실제 화면 확인 — 특히 1단계는 상태 7종을 만들어 봐야 한다. `decision_plans.status` 를 Supabase SQL Editor 에서 직접 바꿔 가며 확인
3. 마이그레이션은 `supabase db push` 전에 **원격 `schema_migrations` 버전과 파일명 순서가 맞는지** 확인 — PROGRESS.md에 기록된 함정
4. RLS 변경 후에는 계정 2개로 격리 확인 (남의 알림 안 보이는지, 멤버가 방장 기능 못 쓰는지)

## 와이어프레임과 일부러 달라진 것

### 캘린더(배치 3 · 9) — 리스트형 → 월 그리드

와이어프레임 B3 §9 는 **월 그리드 없이** 날짜별 카드 리스트만 그렸다.
구현은 **월 그리드 + 고른 날짜의 일정** 으로 바꿨다.

- 달을 넘기는 헤더는 있는데 정작 달력처럼 보이지 않아, "이 달 언제가 비었나" 를
  한눈에 볼 수 없었다. 그룹 약속을 잡는 앱에서 그게 캘린더 탭의 존재 이유에 가깝다
- 그리드는 `src/features/calendar/MonthGrid.tsx` 에 직접 그렸다.
  `react-native-calendars` 는 순수 JS 라 Expo Go 에서 돌아가긴 하지만, 이 프로젝트는
  모든 색이 `tailwind.config.js` 토큰이라 테마를 비트는 쪽이 손이 더 많이 간다
- 겹침 배너와 `EventCard` 는 1단계에서 맞춘 모양을 그대로 쓴다. 리스트의 범위만
  "그 달 전체" → "고른 날" 로 좁아졌다

> 남은 한계: 여러 날에 걸친 일정은 **시작일에만** 점이 찍힌다.
> 기존 `groupByDay()` 도 `starts_at` 기준이라 동작은 일관된다.

---

## 범위 밖

- 카카오 로그인·장소 검색(외부 콘솔 작업 선행 필요) — PROGRESS.md "남은 일" 그대로
- 배치 2·3(로그인·내 그룹·캘린더 등)은 **구현이 와이어프레임과 이미 대체로 일치**하므로 별도 작업으로 잡지 않는다. 1~5단계를 하며 눈에 띄는 차이만 그때그때 맞춘다
