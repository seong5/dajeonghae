# 다정해 (dajeonghae)

> **언제, 어디서 만날지, 다정해요**

친구 모임 · 커플 · 소모임이 **"언제 만날지"** 와 **"어디서 뭘 먹을지"** 를 함께 정하는 모바일 앱입니다.
그룹 채팅에서 "아무거나", "다 좋아" 하다가 정작 아무것도 안 정해지는 상황을 없애는 게 목표예요.

- 이름 뜻: **다정하다**(따뜻한 관계) + **다(모두) 정해**(함께 결정)
- 개발 진행 상황은 [PROGRESS.md](./PROGRESS.md), 코드 규칙은 [AGENTS.md](./AGENTS.md) 를 봐 주세요.

---

## 어떻게 동작하나요

1. 그룹을 만들고 **6자리 초대코드**로 친구를 부릅니다.
2. 멤버 누구나 **후보**를 올립니다 — 장소는 카카오 지도에서 검색, 시간은 날짜 선택으로.
3. 후보마다 **좋아요 / 싫어요** 를 누릅니다. 다른 사람 화면에도 바로 반영돼요 (Supabase Realtime).
4. 마감 시각이 되면 서버가 **자동으로 확정**합니다.
5. 확정된 약속은 **캘린더 일정으로 자동 전환**되고, 겹치는 일정이 있으면 알려 줍니다.

### 확정 규칙

기본 규칙은 `plurality`(최다득표)입니다. 점수는 `좋아요 − 싫어요`.

| 상황 | 어떻게 되나요 |
| --- | --- |
| 단독 1위가 있음 | 그 후보로 확정 |
| **아무도 좋아요를 안 누름** | **싫어요가 가장 적은 후보로 확정** (동률이면 먼저 올라온 후보) |
| 후보가 아예 없음 | `no_winner` — 확정하지 않음 |
| **최고 점수가 동점** | **`tie` 로 멈추고 방장이 고름** (`resolve_tie_manually`) |

`majority`(과반) / `unanimous`(전원) 규칙은 스키마에 예약돼 있고, 기준 미달이면 자동 구제 없이 `no_winner` 가 됩니다.

### 알림

**새 후보 / 마감 임박(30분 전) / 최종 확정** 세 가지 + 방장에게만 가는 **동점 알림**뿐입니다.
투표할 때마다 보내지 않아요. 중복 발송은 DB 의 부분 유니크 인덱스가 막습니다.

---

## 기술 스택

| 영역 | 선택 |
| --- | --- |
| Frontend | React Native — Expo SDK 57 (managed), expo-router |
| 상태관리 | Zustand |
| 스타일링 | NativeWind v4 |
| Backend | Supabase (Auth · Postgres · Realtime · Edge Functions) |
| 인증 | 카카오 소셜 로그인 (Supabase Auth 의 Kakao OAuth) |
| 장소 검색 | 카카오 로컬 API — **Edge Function 프록시 경유** |

```
app/                    expo-router 라우트 (화면)
src/
  components/           재사용 UI
  hooks/                Realtime 구독, 푸시 등록
  lib/                  supabase 클라이언트, env, 카카오 검색, 날짜 포맷
  stores/               Zustand 스토어
  types/                DB 타입
supabase/
  migrations/           SQL 마이그레이션 (번호순)
  functions/            Edge Functions (Deno)
```

---

## 처음 연결하기

`.env` 가 없어도 앱은 뜹니다 — 대신 **"설정이 조금 더 필요해요"** 안내 화면이 나와요.
아래를 차례로 하면 실제로 동작하기 시작합니다.

### 0. 설치

```bash
npm install
```

> `.npmrc` 의 `legacy-peer-deps=true` 는 지우지 마세요.
> expo-router 가 끌어오는 `react-dom` 과 Expo 가 고정한 `react` 의 peer 충돌을 피하는 설정입니다.

### 1. Supabase 프로젝트 만들기

1. [supabase.com](https://supabase.com) 에서 새 프로젝트 생성
2. **Project Settings → API** 에서 `Project URL` 과 `anon public` 키 복사
3. `.env` 만들기

```bash
cp .env.example .env
```

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://<프로젝트>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
EXPO_PUBLIC_APP_SCHEME=dajeonghae
```

anon key 는 앱 번들에 들어가지만 RLS 로 보호되므로 노출돼도 괜찮습니다.
**카카오 REST API 키는 절대 여기 넣지 마세요.**

### 2. Supabase CLI 로 스키마 올리기

```bash
brew install supabase/tap/supabase     # 또는 https://supabase.com/docs/guides/cli
supabase init                          # supabase/config.toml 생성 (기존 migrations 는 건드리지 않음)
supabase link --project-ref <프로젝트 ref>
supabase db push                       # migrations/ 를 번호 순서대로 적용
```

> 이미 적용된 프로젝트라면 `db push` 는 아무것도 하지 않습니다.
> 마이그레이션 파일명은 원격 `schema_migrations` 의 버전과 일치시켜 두었습니다 —
> 이름을 바꾸면 CLI 가 같은 마이그레이션을 다시 올리려다 깨지니 주의하세요.

Supabase MCP 를 쓰면 CLI 없이도 적용·조회가 됩니다:

```bash
claude mcp add --scope local --transport http supabase "https://mcp.supabase.com/mcp"
# 그다음 /mcp → supabase → Authenticate
```

로컬에서 돌려 보려면 `supabase start` 후 `supabase db reset` 을 씁니다.
`pg_cron` / `pg_net` 이 없는 로컬 환경에서도 마이그레이션은 통과하도록 만들어 뒀습니다
(경고만 남기고 정기 실행 등록을 건너뜁니다).

DB 타입을 다시 생성하려면:

```bash
supabase gen types typescript --linked > src/types/database.ts
```

### 3. 로그인 켜기

**이메일+비밀번호** 가 기본입니다. Supabase 에서 처음부터 켜져 있지만,
개발 중에는 대시보드 → **Authentication → Sign In / Providers → Email** 에서
**"Confirm email" 을 꺼 주세요.** 켜져 있으면 가입해도 세션이 오지 않고 메일 확인을 기다립니다
(테스트 계정을 여러 개 만들어야 하는데 매번 메일 확인은 불가능합니다).

같은 화면의 **Leaked password protection** 은 켜 두는 걸 권합니다.

### 3-1. 카카오 로그인 (선택 — 나중에)

앱의 카카오 버튼은 지금 "준비 중" 으로 비활성화돼 있습니다. 아래를 마치면 열 수 있습니다.

> ⚠️ 카카오 로그인을 붙일 때 **WebCrypto 폴리필도 같이** 넣어야 합니다.
> React Native 에는 `crypto.subtle` 이 없어 PKCE 가 `plain` 으로 폴백합니다
> (앱 로그에 경고가 뜹니다). `expo-crypto` 로 `crypto.subtle.digest` 를 채워 주세요.
> 이메일+비밀번호 흐름은 PKCE 를 타지 않아 지금은 문제가 없습니다.

1. [카카오 개발자 콘솔](https://developers.kakao.com) → 애플리케이션 추가
2. **카카오 로그인** 활성화, **동의 항목**에서 닉네임·프로필 사진 체크
3. **보안 → Client Secret** 생성
4. 카카오의 **Redirect URI** 에 Supabase 콜백 주소 등록:
   `https://<프로젝트>.supabase.co/auth/v1/callback`
5. Supabase 대시보드 → **Authentication → Providers → Kakao** 를 켜고 REST API 키(client id)와 client secret 입력
6. Supabase → **Authentication → URL Configuration → Redirect URLs** 에 앱 콜백 추가
   - 개발 빌드 / 실기기: `dajeonghae://auth-callback`
   - Expo Go: 터미널에 찍히는 `exp://192.168.x.x:8081/--/auth-callback` 도 함께 등록

### 4. Edge Function 배포

```bash
supabase secrets set KAKAO_REST_API_KEY=<카카오 REST API 키>
supabase secrets set EXPO_ACCESS_TOKEN=<선택 - Expo 계정 access token>

supabase functions deploy kakao-search
supabase functions deploy dispatch-notifications
```

로컬 실행은 `supabase functions serve` (Deno 필요). 시크릿은 `supabase/.env` 에 둡니다 — gitignore 대상입니다.

### 5. 정기 실행 연결하기

`0005` 마이그레이션이 `pg_cron` 잡 세 개를 등록합니다.

| 잡 | 주기 | 하는 일 |
| --- | --- | --- |
| `dajeonghae_resolve_due_plans` | 매분 | 마감된 투표 자동 확정 |
| `dajeonghae_closing_soon` | 5분마다 | 마감 30분 전 알림 적재 |
| `dajeonghae_dispatch_push` | 매분 | 큐에 쌓인 알림을 Edge Function 으로 발송 |

푸시 발송만 프로젝트 URL 과 service role 키가 필요합니다.
커밋할 수 없는 값이라 배포 후 **SQL Editor 에서 직접** 채워 넣습니다.

```sql
insert into private.runtime_config (key, value) values
  ('supabase_url',     'https://<프로젝트>.supabase.co'),
  ('service_role_key', '<service_role 키>')
on conflict (key) do update set value = excluded.value, updated_at = now();
```

비워 두면 발송 함수가 조용히 아무것도 하지 않습니다. 확정과 알림 적재는 그대로 동작해요.

### 6. 푸시 알림 (선택)

- `app.json` 의 `extra.eas.projectId` 를 채워야 푸시 토큰이 발급됩니다 (`eas init`).
- **Expo Go(안드로이드)에서는 원격 푸시를 받을 수 없습니다** — SDK 53부터 development build 가 필요해요.
- 시뮬레이터에서도 토큰이 발급되지 않습니다.
- 조건이 안 되면 앱은 조용히 넘어가고, **나 → 알림** 화면에 이유를 보여 줍니다.

---

## 개발

```bash
npm start                 # Expo 개발 서버
npm run ios / android     # 시뮬레이터로 바로 실행
npm run typecheck         # tsc --noEmit
npm run db:reset          # 로컬 DB 초기화 + 마이그레이션 재적용
npm run db:push           # 원격 프로젝트에 마이그레이션 반영
npm run fn:serve          # Edge Function 로컬 실행
```

### 지켜야 할 것

- **RLS 필수.** 새 테이블을 만들면 정책도 같이 만듭니다.
  `group_members` 정책 안에서 `group_members` 를 직접 조회하면 무한 재귀가 납니다 —
  멤버십 판정은 반드시 `public.is_group_member()` 같은 `security definer` 헬퍼를 거치세요.
- **카카오 REST API 키는 앱에 넣지 않습니다.** Edge Function 시크릿으로만 둡니다.
- 사용자에게 보이는 문구는 **한국어, 다정한 말투**로 씁니다.
- 결제는 아직 없습니다. `groups.plan` 컬럼(`free`/`pro`)만 미리 있습니다.

## 라이선스

[MIT](./LICENSE)
