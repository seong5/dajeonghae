# 다정해 (dajeonghae)

> **언제, 어디서 만날지, 다정해요**

친구 모임 · 커플 · 소모임이 **"언제 만날지"** 와 **"어디서 뭘 먹을지"** 를 함께 정하는 모바일 앱입니다.
그룹 채팅에서 "아무거나", "다 좋아" 하다가 정작 아무것도 안 정해지는 상황을 없애는 게 목표예요.

- 이름 뜻: **다정하다**(따뜻한 관계) + **다(모두) 정해**(함께 결정)
- 개발 진행 상황은 [PROGRESS.md](./PROGRESS.md), 코드 규칙은 [AGENTS.md](./AGENTS.md) 를 봐 주세요.
- 스토어에 올리는 절차는 [docs/release-ios.md](./docs/release-ios.md) 에 따로 정리해 두었습니다.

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

**정하기 시작 / 새 후보 / 마감 임박(30분 전) / 최종 확정** 네 가지 + 방장에게만 가는
**동점 알림**뿐입니다. 투표할 때마다 보내지 않아요.
중복 발송은 DB 의 부분 유니크 인덱스가 막습니다 — 단 `new_option` 만 예외라 후보를 담은
개수만큼 나갑니다.

이 목록은 `docs/legal/terms.md` 제11조가 이용자에게 약속한 것이므로 함께 고쳐야 합니다.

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

### 3-1. 카카오 로그인

> ✅ **연동은 끝났고 실기기에서 로그인됩니다** (2026-08-29 확인).
> 아래는 **처음 연결할 때의 절차**이자 막혔을 때 되짚을 기록입니다.

> ✅ **WebCrypto 폴리필은 들어갔습니다** — `src/lib/webcrypto.ts`.
> Hermes 에는 `crypto.subtle` 이 없어 PKCE code challenge 가 `s256` 이 아니라
> `plain` 으로 떨어지고 있었습니다. `expo-crypto` 로 `crypto.subtle.digest` 와
> `getRandomValues` 를 채워 해결했습니다. 자세한 근거는 그 파일 머리 주석에 있습니다.
> (이메일+비밀번호 흐름은 PKCE 를 타지 않아 원래 영향이 없었습니다.)

**앱에 넣을 값은 하나도 없습니다.** `.env` 도 `src/lib/env.ts` 도 손대지 않습니다 —
`EXPO_PUBLIC_` 이 붙는 순간 번들에 박혀 누구나 꺼내 쓸 수 있게 됩니다.
아래 값들은 전부 두 콘솔 안에서만 오갑니다.

| # | 값 | 얻는 곳 | 넣는 곳 |
| --- | --- | --- | --- |
| 1 | `https://<프로젝트>.supabase.co` | 고정 | 카카오 → 웹 플랫폼 도메인 |
| 2 | `https://<프로젝트>.supabase.co/auth/v1/callback` | 고정 | 카카오 → 리다이렉트 URI |
| 3 | **REST API 키** | 카카오 → 앱 → 플랫폼 키 | Supabase → Kakao 프로바이더 `Client ID` |
| 4 | **Client Secret** | 카카오 → 앱 → 플랫폼 키 | Supabase → Kakao 프로바이더 `Client Secret` |
| 5 | `dajeonghae://auth-callback` | 앱이 생성 (`authStore.ts:20`) | Supabase → Redirect URLs |
| 6 | `exp://192.168.x.x:8081/--/auth-callback` | Expo Go 실행 시 터미널 | Supabase → Redirect URLs |
| 7 | REST API 키 (**#3 과 같은 키**) | 위와 동일 | Supabase → Edge Functions → Secrets (아래 4장) |

#### 카카오 개발자 콘솔

> ⚠️ **콘솔 메뉴가 바뀌었습니다.** 리다이렉트 URI 와 클라이언트 시크릿이 예전의
> 「제품 설정 → 카카오 로그인 → 일반/고급」이 아니라 **[앱] → [플랫폼 키] → [REST API 키]**
> 아래에 있습니다. 「카카오 로그인」 메뉴에는 사용 설정과 동의항목만 남았습니다.

1. [카카오 개발자 콘솔](https://developers.kakao.com/console/app) → 애플리케이션 추가
2. **[앱] → [플랫폼 키]** 에서 **웹 도메인**에 #1 등록.
   이걸 먼저 해야 리다이렉트 URI 등록란이 열립니다.
3. **[앱] → [플랫폼 키] → [REST API 키] → [리다이렉트 URI]** 에 #2 등록
   (틀리면 로그인할 때 `KOE006`)
4. **[카카오 로그인] → [사용 설정]** 을 **ON** (안 켜면 `KOE004`)
5. **[앱] → [플랫폼 키] → [REST API 키] → [클라이언트 시크릿]** 코드 생성 후
   **활성화 상태를 「사용함」으로** 바꾸기
   (생성만 하고 「사용 안 함」이면 Supabase 는 secret 을 보내는데 카카오가 안 받아 실패합니다)
6. **[카카오 로그인] → [동의항목]** 을 아래대로 설정
   | 항목 | ID | 설정 |
   | --- | --- | --- |
   | 닉네임 | `profile_nickname` | **필수 동의** |
   | 프로필 사진 | `profile_image` | **선택 동의** |
   | 카카오계정(이메일) | `account_email` | **필수 동의** |

   > **동의항목을 바꾸면 `docs/legal/privacy.md` 의 1-1 표를 반드시 같이 고쳐야 합니다.**
   > 처리방침이 무엇을 받는지 항목별로 약속하고 있어, 콘솔과 어긋나는 순간 문서가
   > 거짓이 됩니다. (실제로 한 번 어긋난 적이 있어 바로잡았습니다.)
   >
   > 사진을 선택 동의로 둔 것은 거절해도 지장이 없기 때문입니다 — `handle_new_user()`
   > 가 `avatar_url` 에 `null` 을 넣고 앱이 이름 첫 글자 아바타로 떨어집니다.
   > 반면 닉네임이 없으면 `'친구'` 가 되어 모임에서 서로를 못 알아봅니다.

#### Supabase 대시보드

7. **Authentication → Sign In / Providers → Kakao** 를 켜고 #3 · #4 입력.
   `account_email` 이 필수 동의라 이메일은 항상 들어옵니다. 그래도
   **"Allow users without an email" 은 켜 두는 편이 낫습니다** — 나중에 동의항목을
   선택으로 되돌릴 여지가 남고, 켜 둔다고 손해는 없습니다.
8. **Authentication → URL Configuration → Redirect URLs** 에 앱 콜백 추가
   - 개발 빌드 / 실기기: `dajeonghae://auth-callback`
   - Expo Go: 터미널에 찍히는 `exp://192.168.x.x:8081/--/auth-callback` 도 함께 등록.
     IP 가 바뀔 때마다 다시 등록해야 하니 `exp://**` 로 넣어 두면 편합니다 —
     **개발용입니다. 배포 전에 지우세요.**

#### 막혔을 때

| 증상 | 원인 |
| --- | --- |
| `KOE004` | 카카오 로그인 사용 설정이 OFF (4번) |
| `KOE006` | 리다이렉트 URI 불일치 (3번) — 끝의 `/auth/v1/callback` 확인 |
| 카카오가 secret 을 거부 | 클라이언트 시크릿이 「사용 안 함」 (5번) |
| `requested path is invalid` | Supabase Redirect URLs 누락 (8번) |
| 앱에 "Kakao 프로바이더를 켜 주세요" | 7번 미완 (`src/stores/authStore.ts:332`) |
| 로그인은 됐는데 닉네임이 `친구` | 동의항목에서 `profile_nickname` 이 필수가 아님 (6번) |

### 3-2. Apple 로그인 (iOS 필수)

> **왜 필요한가**: App Store 심사 지침 **4.8** 은 제3자 소셜 로그인(카카오)을 제공하는
> 앱에 Sign in with Apple 을 **함께** 제공하도록 요구합니다. 없으면 반려됩니다.
> 안드로이드에는 해당하지 않아 앱이 버튼을 그리지 않습니다.

**카카오와 달리 네이티브 시트를 씁니다.** 브라우저를 거치지 않으므로
**Redirect URLs 에 아무것도 추가하지 않습니다.**

| # | 값 | 넣는 곳 |
| --- | --- | --- |
| 1 | `com.dajeonghae.app` (번들 ID) | Supabase → Authentication → Providers → Apple → **Client IDs** |

1. **Apple Developer** → Certificates, Identifiers & Profiles → Identifiers →
   App ID `com.dajeonghae.app` → **Sign in with Apple** 체크.
   EAS 자격증명 설정이 자동으로 켜 주기도 하지만 확인하세요.
2. **Supabase → Authentication → Providers → Apple** 을 켜고 **Client IDs** 에
   번들 ID 를 넣습니다.

> ⚠️ **Services ID · Team ID · Key ID · 비밀키(.p8)는 필요 없습니다.**
> 그건 **웹 OAuth** 용이고 우리는 네이티브 시트(`signInWithIdToken`)만 씁니다.
> 이 넷을 만들려다 막히는 경우가 많은데, 애초에 쓰지 않습니다.

3. `app.json` 은 이미 준비돼 있습니다 — `ios.usesAppleSignIn: true` 와
   `plugins` 의 `expo-apple-authentication`.
   **엔타이틀먼트가 네이티브 설정이라 `npm run ios` 로 다시 빌드해야 반영됩니다.**

#### 막혔을 때

| 증상 | 원인 |
| --- | --- |
| `Unsupported provider` | 2번 미완 — Apple 프로바이더가 꺼져 있음 |
| `Invalid client` / 토큰 거부 | Client IDs 에 번들 ID 가 없음 (2번) |
| 버튼이 안 보임 | 안드로이드이거나 iOS 13 미만. 의도된 동작입니다 |
| 이름이 「친구」로 들어옴 | 애플은 이름을 **최초 승인 때 한 번만** 줍니다. 다시 받으려면 iPhone 설정 → Apple ID → 암호 및 보안 → 「Apple ID를 사용 중인 앱」 → 다정해 → **사용 중단** 후 재로그인 |
| 시트·Face ID 까지 성공한 뒤 「가입을 완료할 수 없습니다」 | **1번을 켠 직후라면 애플 인증 서버 전파를 기다리는 중입니다.** 설정을 뒤지지 말고 **하루 두고 다시** 해 보세요. 실제로 두 시간 뒤엔 실패, 다음 날엔 아무것도 안 바꾸고 성공했습니다 (`TROUBLESHOOTING.md`) |

### 4. Edge Function 배포

> **CLI 없이도 됩니다.** 시크릿은 대시보드 → **Edge Functions → Secrets** 에서
> 직접 넣을 수 있고, 키가 셸 기록에 남지 않아 오히려 안전합니다.
> `kakao-search` 는 **이미 배포돼 있으므로**, 장소 검색은 `KAKAO_REST_API_KEY`
> 하나만 넣으면 살아납니다. 여기 쓰는 값은 3-1 의 REST API 키와 **같은 키**입니다.

```bash
supabase secrets set KAKAO_REST_API_KEY=<카카오 REST API 키>
supabase secrets set EXPO_ACCESS_TOKEN=<선택 - Expo 계정 access token>

supabase functions deploy kakao-search
supabase functions deploy dispatch-notifications
```

로컬 실행은 `supabase functions serve` (Deno 필요). 시크릿은 `supabase/.env` 에 둡니다 — gitignore 대상입니다.

> **함수마다 `deno.json` 이 하나씩 있습니다.** 의존성 선언을 함수 폴더 안에 두어야
> CLI 가 배포할 때 임포트 맵을 찾습니다 — 공용 `supabase/functions/deno.json` 만
> 두면 `Relative import path "@supabase/supabase-js" not prefixed with …` 로 400 이
> 납니다. 공용 파일은 `_shared/` 와 `lint`·`fmt` 설정용으로 남겨 둡니다.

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

### Supabase advisor 에서 나오는 것들

대시보드 **Advisors** 나 `get_advisors` 를 돌리면 항목이 여럿 뜹니다.
**의도한 것과 아직 안 고친 것을 섞지 마세요.** 섞이면 진짜 할 일이 소음에 묻힙니다.

**의도한 것 — 그대로 둡니다**

| 항목 | 대상 | 왜 그대로 두나 |
| --- | --- | --- |
| `0008 rls_enabled_no_policy` (INFO) | `private.runtime_config` · `private.rate_limits` | RLS 만 켜고 정책을 **일부러** 안 만들었습니다. 「정책 없음 = 아무도 접근 못 함」이 의도입니다. 접근하는 함수는 소유자 권한으로 돌아 지나갑니다. |
| `0029 authenticated_security_definer_function_executable` (WARN) × 14 | `is_group_member` 등 RLS 헬퍼와 앱이 부르는 RPC | RLS 정책은 **호출자 권한으로** 평가됩니다. `authenticated` 에서 회수하면 앱이 죽습니다. |

근거는 코드에도 적혀 있습니다 — `20260811055646_harden_functions.sql` 말미(`runtime_config`),
`20260826092740_kakao_search_rate_limit.sql`(`rate_limits`).

**아직 안 고친 것 — 할 일입니다**

| 항목 | 무엇 |
| --- | --- |
| `auth_leaked_password_protection` (WARN) | 유출 비밀번호 차단(HaveIBeenPwned)이 꺼져 있습니다. 카카오 로그인이 주 경로여도 이메일 가입이 열려 있는 한 유효한 위험입니다. 대시보드 → Authentication 설정에서 켭니다. |

## 라이선스

© 2026 신성오. All rights reserved.

이 저장소는 열람용으로 공개되어 있으며 오픈소스가 아닙니다.
저작권자의 사전 서면 허락 없이 코드 · 디자인 · 문서의 전부 또는 일부를 복제 · 수정 · 배포하거나
상업적으로 이용할 수 없습니다. 문의: greenbi0852@gmail.com
