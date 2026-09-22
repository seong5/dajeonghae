# App Store 출시 절차 (iOS)

> 스토어에 올리기까지 무엇을 어떤 순서로 해야 하는지 모아 둔 문서입니다.
> `README.md` 는 **개발 환경을 연결하는 법**이고, 이 문서는 **심사에 제출하는 법**입니다.
>
> 상태 표기: ✅ 이미 되어 있음 · ⚠️ 손봐야 함 · ⛔ 해결 전에는 제출하면 안 됨

---

## 0. 지금 제출하면 반려되는 것

절차보다 이게 먼저입니다. **아래가 남아 있는 한 빌드를 올려도 심사에서 돌아옵니다.**

> **2026-09-02 — 첫 제출이 「지침 2.1 Information Needed」로 반려됐습니다.**
> 앱에 문제가 발견된 것이 아니라, 심사 이력이 적은 신규 개발자 계정이라 애플이 자료를
> 더 요구한 것입니다. **답변 원고와 보내는 곳은 `docs/appstore-review-reply.md`** 에 있습니다.
> 처음에는 새 빌드 없이 답장만으로 되는 건이었으나, 아래 「지침 1.2 대응」을 구현하면서
> **그 기능이 새 빌드에만 있게 됐습니다.** 이제는 빌드를 올려 1.0 에 붙여 **재제출**하고,
> 해결 센터 답장은 그것과 **함께** 보냅니다.
> 요구 목록에 **"user-generated content, including the required content reporting and
> blocking mechanisms"** 가 들어 있어서, 답변만 보내면 다음 라운드에 **지침 1.2** 로
> 다시 반려될 상황이었습니다. 그래서 아래 「지침 1.2 대응」을 먼저 구현했습니다.

| ⛔ | 무엇 | 근거 | 심사 지침 |
| --- | --- | --- | --- |
| 1 | **신고·차단이 담긴 새 빌드를 아직 안 올렸습니다.** DB 는 준비됐지만 TestFlight 빌드가 `b15001c` 이전입니다 | `eas.json` 의 `production` 프로필 | 1.2 |
| 2 | **Supabase Redirect URLs 에 `exp://**` 가 남아 있습니다.** Expo Go 개발용 | `README.md` 「3-1. 카카오 로그인」 | — (보안) |

**⛔1 을 두고 심사 답장을 보내지 마세요.** 답장은 그 자체로 심사를 다시 큐에 넣고
심사자가 즉시 앱을 엽니다. 지금 TestFlight 에 있는 빌드에는 신고·차단 화면이 **아예
없어서**, 답변이 약속한 경로를 심사자가 찾지 못합니다.

순서: **새 빌드 → 실기기에서 신고·차단·동의 체크박스를 실제로 눌러 확인 → 그 다음에
심사 답장** (`docs/appstore-review-reply.md`).

### ✅ 지침 1.2 (User-Generated Content) 대응 (2026-09-02)

애플이 UGC 앱에 요구하는 다섯 가지입니다. **심사 답변과 영상에서 이 경로를 그대로 보여 주세요.**

> ⚠️ **서버는 준비됐지만 TestFlight 빌드에는 아직 없습니다**(⛔1). 시연 영상은 새 빌드를
> 올린 뒤에 찍으세요.

| 요건 | 어디에 있나 | 화면 경로 |
| --- | --- | --- |
| 1. 불쾌한 콘텐츠 무관용 정책에 **이용자가 동의** | 로그인·가입 화면의 체크박스. 체크 전에는 카카오·Apple·이메일 **세 경로가 모두 잠깁니다.** 동의 시각·버전은 `profiles.terms_agreed_at`·`terms_version` 에 남습니다 | 앱 실행 → 로그인 화면 |
| 2. 부적절한 콘텐츠 **필터링** | 서버가 등록 단계에서 거부합니다. `private.banned_words` + `reject_banned_words()` 트리거 — 후보·정하기·일정·모임 이름·닉네임 | 후보 이름에 욕설을 넣고 등록 |
| 3. **신고** + 24시간 내 조치 | `submit_report()` RPC. 신고하면 **그 자리에서 신고자 화면에서 사라집니다.** 방장·정하기 생성자가 그 후보를 바로 지울 수도 있습니다 | 정하기 → 후보 카드 ⋯ → 「신고하기」 |
| 4. 학대하는 이용자 **차단** | `blocked_users`. 차단하면 그 사람의 후보·이름·사진이 나에게만 가려집니다(투표 결과는 그대로) | 모임 정보 → 멤버 ⋯ → 「차단하기」 / 해제는 마이 → 「차단한 사용자」 |
| 5. 개발자 **연락처 게시** | 「마이」 탭 「문의하기」(`mailto:`) + 개인정보 처리방침 8장 | 마이 → 문의하기 |

구현 근거: `supabase/migrations/20260902060000_moderation.sql` ·
`…060100_moderate_options.sql` · `…060200_terms_consent.sql` · `…060300_banned_words.sql`,
약관 제8조의2 · 제9조의2.

운영자 조치는 화면 없이 SQL Editor 로 합니다 —
`select * from public.reports where status = 'pending' order by created_at;` 로 확인하고,
콘텐츠를 지운 뒤 `status` 를 `actioned` 로 바꿉니다. 게시자 정지는 Supabase Auth 의
**Ban user**(`ban_duration`)로 하며, 이 앱은 RLS 가 전부 `to authenticated` 라 정지 즉시
아무것도 할 수 없게 됩니다.

### ✅ 해결된 것 (2026-09-02)

**신고·차단 마이그레이션 4개를 원격에 반영했습니다** (`supabase db push`, 07:0x).
`20260902060000` ~ `060300` 이 원격 `schema_migrations` 에 올라갔고, 찍어서 확인했습니다 —
`reports` · `blocked_users` 생성(**RLS on, 정책 4개**), `profiles.terms_agreed_at` ·
`terms_version` 추가, `submit_report()` · `reject_banned_words()` 등록,
금칙어 31개, 금칙어 트리거 **5개**(후보 · 정하기 · 일정 · 모임 · 닉네임 — 1.2 표의
「필터링」 행이 약속하는 다섯 곳과 일치). `tsc --noEmit` 통과.

`get_advisors(security)` 에 새로 생긴 문제는 없습니다. `submit_report` 이 「로그인 사용자가
부를 수 있는 SECURITY DEFINER」 로 뜨지만 **의도한 것**입니다 — `reports` 에 INSERT 정책을
두지 않고 이 함수 하나만 쓰기 경로로 열어 둔 구조라, 이미 있는 다른 RPC 18개와 같은 성격입니다.
`private.banned_words` 의 「RLS 켜졌는데 정책 없음」(INFO)도 의도한 것입니다 —
`private` 스키마는 앱에 노출되지 않습니다.

무관한 것 하나: **Auth 의 「유출된 비밀번호 차단」이 꺼져 있습니다.** 이메일+비밀번호
가입을 받으므로 켜 두는 편이 낫습니다(대시보드 Authentication → Policies). 심사와는 무관합니다.


⛔ 로 적혀 있던 두 개는 실제 서버 상태를 찍어 보니 이미 해결돼 있었습니다.
**여기 근거를 남겨 두는 이유는, 낡은 ⛔ 때문에 멀쩡한 것을 다시 고치려 들었기 때문입니다.**

| 무엇 | 확인한 근거 |
| --- | --- |
| 장소 검색 502 | **해결.** `KAKAO_REST_API_KEY` 시크릿이 들어갔습니다. `function_edge_logs` 에 `kakao-search`(`942db943…`) **200** 기록(마지막 `2026-09-02 06:54:51Z`), TestFlight 에서 후보 등록 → 장소 검색이 실제로 됩니다 |
| 푸시 미발송 | **해결.** `dispatch-notifications` 배포됨 · `private.runtime_config` 2행 · cron 3개(`dajeonghae_resolve_due_plans` · `_closing_soon` · `_dispatch_push`) 등록 · `notification_queue` 42건 중 **8건 발송**(마지막 `closing_soon` `2026-09-02 06:56:01Z`). **TestFlight 실기기에서 수신까지 확인했습니다** |

`new_option` 만 8건 쌓인 채 발송 0건입니다. 등록된 푸시 토큰이 1개뿐이라(프로필 5명)
**수신자에게 토큰이 없어서**일 가능성이 큽니다 — 단정하지 말고 새 빌드 테스트 때 함께 보세요.

### ✅ 해결된 것 (2026-08-31)

| 무엇 | 결과 |
| --- | --- |
| Apple 로그인 실패 | **해결.** 원인은 애플 인증 서버 전파 — 설정은 처음부터 맞았고, 하루 뒤 그대로 성공(`auth.identities` apple 행 `2026-08-29 05:39:40+00`). 경위는 `TROUBLESHOOTING.md` |
| 카카오 로그인 미연동 | **해결.** `/auth/v1/callback` → `grant_type=pkce` → 세션 발급까지 `edge_logs` 로 확인 |
| 진단용 에러 코드 노출 | **되돌림.** `authStore.signInWithApple` 의 세 곳을 한국어 문구와 `describeAuthError(…, 'Apple')` 로 |

로그인 두 개가 다 살아났으므로 **지침 4.8(카카오를 제공하면 Sign in with Apple 도 함께)
요건은 충족**입니다.

---

## 1. 준비 — 계정과 도구

- [ ] **Apple Developer Program** 개인 멤버십 (연 $99). App ID 에 Sign in with Apple
      capability 를 이미 설정했으므로(`PROGRESS.md` 「Apple 로그인」) 가입은 끝난 것으로
      보입니다. **만료일만 확인**하세요 — 만료되면 빌드 업로드부터 막힙니다.
- [ ] **App Store Connect → 계약(Agreements)** 에서 무료 앱 계약에 동의. 안 하면 앱 등록
      자체가 안 됩니다. 무료 앱만 낼 거라면 은행·세금 정보는 필요 없습니다.
      개인 개발자로 낼 수 있고 **사업자 등록은 필요하지 않습니다**
      (`docs/legal/README.md` 의 사업자 정보 행과 같은 판단).
- [ ] `npm i -g eas-cli` → `eas login`.
      ✅ `extra.eas.projectId` 는 **이미 채워져 있습니다** (`app.json`, `237c3a41-…`).
      `PROGRESS.md` 의 「`eas init` 으로 채우기」는 이미 해결된 항목입니다.
- [x] `supabase` CLI — 설치했습니다(2026-09-02, `brew install supabase/tap/supabase`).
      Edge Function 배포와 시크릿은 끝났고, 남은 용도는 **`supabase db push`(⛔1)** 입니다.

---

## 2. 앱 설정 점검 — `app.json`

**✅ 이미 되어 있는 것** (다시 건드리지 마세요)

| 항목 | 값 | 왜 중요한가 |
| --- | --- | --- |
| `ios.bundleIdentifier` | `com.dajeonghae.app` | App Store Connect 의 앱과 짝이 됩니다. 한 번 정하면 못 바꿉니다 |
| `ios.usesAppleSignIn` | `true` | 엔타이틀먼트. 없으면 애플 로그인이 빌드에서 죽습니다 |
| `infoPlist.ITSAppUsesNonExemptEncryption` | `false` | **수출 규정 질문을 건너뜁니다.** 없으면 업로드할 때마다 물어봅니다 |
| `assets/icon.png` | 1024×1024 | 스토어 아이콘 규격 충족 |
| `expo-image-picker` 권한 문구 | 한국어 3종 | 문구가 없거나 영어면 5.1.1 반려 사유 |

**⚠️ 손봐야 할 것**

- ✅ **`ios.buildNumber` 는 일부러 없습니다** — `eas.json` 의 `appVersionSource: "remote"` 와
  `production` 프로파일의 `autoIncrement` 가 대신합니다. 근거는 아래 3장.
- ✅ **`ios.supportsTablet` 은 `false` 로 정했습니다** (2026-08-31). `true` 면 **iPad
  스크린샷이 필수**가 되는데, iPad 레이아웃을 한 번도 확인하지 않은 상태라 검증 안 된 화면이
  그대로 심사에 가게 됩니다. 되돌릴 수 없는 결정이 아닙니다 — 나중에 iPad 를 지원하기로 하면
  `true` 로 바꾸고 **그때 스크린샷을 준비**하면 됩니다.
  `UIDeviceFamily` 로 들어가는 네이티브 설정이라 **다시 빌드해야 반영**됩니다.
- 권한 문구나 엔타이틀먼트를 고치면 **네이티브를 다시 빌드해야 기기에 반영됩니다**
  (`PROGRESS.md` 2026-08-20 · 「Apple 로그인」 항목에서 두 번 겪은 함정).

---

## 3. 빌드 — EAS Build

`/ios` 는 `.gitignore` 에 있는 **prebuild 산출물**입니다. Xcode 로 직접 아카이브하면
`npx expo prebuild` 가 덮어쓸 때 설정이 날아가므로 EAS 쪽이 맞습니다.

- [x] ~~`eas.json` 생성~~ — **있습니다.** 프로파일 둘: `preview`(내부 확인용,
      `distribution: internal`) · `production`(제출용, `distribution` 기본값 `store`).
      `eas build:configure` 를 돌리지 않고 손으로 썼고, EAS 자체 스키마(`@expo/eas-json`)로
      검증했습니다.
      ⚠️ **`preview` 는 TestFlight 가 아닙니다.** EAS 의 `distribution: internal` 은
      ad hoc 설치 링크이고, TestFlight 의 「내부 테스팅」과는 **이름만 같고 다른 것**입니다.
      TestFlight 에 넣으려면 `production`(store 배포)으로 빌드하고 `eas submit` 해야 합니다.
- [x] ~~`npm i -g eas-cli` · `eas login`~~ — **끝났습니다**(2026-09-02 확인).
      `eas-cli/23.0.0`, 계정 `seong5`. 최신은 23.2.0 이지만 빌드가 도는 버전이라
      갱신은 선택입니다.
- [x] ~~자격증명~~ — **발급돼 EAS 에 보관 중입니다.** 배포 인증서 · 프로비저닝 프로파일 ·
      **APNs 키**(푸시). 빌드 3·4가 성공한 것이 그 증거입니다(`eas build:list`).
      새로 만들 일이 생기면 애플 개발자 계정으로 로그인해 대화형으로 처리됩니다.
- [x] ~~**`EXPO_PUBLIC_*` 세 개를 EAS 환경변수로 등록**~~ — **등록돼 있습니다**
      (2026-09-02 `eas env:list --environment production` 로 확인.
      `EXPO_PUBLIC_SUPABASE_URL` 이 `fwpracsbeavqglzqlzvw` 를 가리키는 것까지 맞습니다).
      **아래 경고는 지우지 마세요** — 환경변수를 하나 더 넣을 때 다시 필요합니다.
      Metro 가 **빌드 시점에** 값을 치환하므로(`src/lib/env.ts`), 로컬 `.env` 는
      클라우드 빌드에 올라가지 않습니다. 빠뜨리면 `env.isConfigured === false` 가 되어
      **설치하자마자 `SetupNeeded` 안내 화면만 뜨는 앱**이 스토어에 올라갑니다.
      **빌드는 그래도 성공하므로 조용히 지나갑니다.**
      ```
      eas env:create --environment production --environment preview \
        --visibility plaintext --name EXPO_PUBLIC_SUPABASE_URL --value ...
      # SUPABASE_ANON_KEY · APP_SCHEME 도 같이. --environment 는 여러 번 받습니다.
      ```
      **`--visibility` 는 `plaintext` 로.** `secret` 으로 만들면 값을 되읽을 수 없어
      `env:list` 와 빌드 로그에 **이름만** 보이고 아래 확인법이 막힙니다. 어차피 앱 번들에
      박히는 값이라(`AGENTS.md`) 숨길 이유가 없습니다.
      프로파일의 `environment` 가 이 값들을 끌어옵니다. `eas env:pull` 로 로컬 `.env` 를
      같은 값으로 맞출 수 있어 **값의 출처가 한 곳**이 됩니다.
- [ ] `eas build -p ios --profile production`
- [ ] `eas submit -p ios` — App Store Connect 로 업로드.
      `eas.json` 의 `submit.production` 은 **일부러 비워 뒀습니다.** `ascAppId` 는 앱을
      등록해야 생기고 `appleId` 는 개인 이메일이라 저장소에 넣지 않습니다. CLI 가 물어봅니다.

### 빌드 번호는 EAS 가 관리합니다 (`appVersionSource: "remote"`)

`app.json` 에 **`ios.buildNumber` 를 넣지 않은 것은 의도입니다.** remote 에서는 그 값이
무시되고, `production` 프로파일의 `autoIncrement: true` 가 매 빌드마다 번호를 올립니다.

손으로 올리는 방식(`local`)을 택하지 않은 이유는 실패 모드입니다 — 깜빡하면 업로드가
거부되는데, 그걸 아는 시점이 **빌드를 다 돌리고 제출하려는 순간**입니다. `local` +
`autoIncrement` 조합은 빌드할 때마다 `app.json` 을 고쳐 커밋도 더러워집니다.

사용자에게 보이는 `version`(`1.0.0`)은 **그대로 `app.json` 에 둡니다.** 이건 사람이 의미를
담아 정하는 값이라 git 에 있는 것이 맞습니다.

> `eas.json` 은 주석을 달 수 없어 이 결정의 근거를 여기에 적어 둡니다.
> **remote ↔ local 을 바꾸려면 이 문단부터 고치세요.**

### 빌드 로그 확인하는 법

| 언제 | 어떻게 |
| --- | --- |
| 진행 중 | `eas build` 가 빌드 페이지 URL 을 찍고 진행을 터미널에 스트리밍합니다 |
| 더 자세히 | `eas build … --verbose-logs`, 그래도 부족하면 `--build-logger-level debug` |
| 지난 빌드 | `eas build:list` (`--status` · `--limit` · `--json`) → `eas build:view <BUILD_ID>` |
| 웹 | expo.dev → 프로젝트 → **Builds** → 해당 빌드 → 단계별 로그 |

**`EXPO_PUBLIC_*` 확인은 빌드 로그를 보는 것보다 빌드 전에 하는 편이 낫습니다.**
빌드를 한 번 돌리고 나서 아는 것은 늦고, 아래가 더 확실합니다.

```bash
eas env:list production
eas env:exec production "node -e 'console.log(process.env.EXPO_PUBLIC_SUPABASE_URL)'"
```

두 번째가 결정적입니다 — **빌드가 실제로 보게 될 환경 그대로** 명령을 실행합니다.
여기서 비면 빌드에서도 빕니다. (`env:exec` 는 환경 이름을 플래그가 아니라 **위치 인자**로
받습니다: `eas env:exec ENVIRONMENT BASH_COMMAND`)

**마지막 확인은 결국 기기입니다.** 설치해서 로그인 화면이 뜨면 성공, `SetupNeeded` 안내
화면이면 환경변수가 안 들어간 것입니다 (`src/lib/env.ts`). 이 실패는 **빌드가 성공한 채로**
지나가므로, 로그를 안 보면 스토어에 올라간 뒤에나 알게 됩니다.

---

## 4. App Store Connect — 앱 등록과 메타데이터

- [ ] **앱 이름 「다정해」 중복 확인.** 이미 선점돼 있으면 표시 이름을 바꿔야 합니다
      (앱 안의 이름까지 바꿀 필요는 없습니다). 이름 30자 · 부제 30자 제한.
- [ ] SKU(내부 식별자, 아무 문자열), 기본 언어 **한국어**, 번들 ID `com.dajeonghae.app` 선택.
- [ ] 카테고리 — **소셜 네트워킹** 또는 **라이프스타일**.
- [ ] 연령 등급 설문 — 이용자 생성 콘텐츠(후보·모임 이름)가 있으므로 정직하게 답하세요.
      「사용자 생성 콘텐츠가 있다」에 **예**, 그리고 **신고·차단 수단이 있다**고 답합니다
      (0장 「지침 1.2 대응」 표가 근거입니다).
- [ ] **스크린샷** — 6.9" iPhone(1320×2868) 이 필수. iPad 는 2장 「`supportsTablet`」 결정에 따름.
- [ ] **Support URL 이 필수인데 아직 없습니다.** 약관·처리방침처럼 Notion 페이지를 하나 더
      만들어 문의 이메일(`greenbi0852@gmail.com`)을 안내하는 것이 가장 빠릅니다.
      ⚠️ **반드시 `…notion.site/…` 공개 주소**여야 합니다 — 편집용 `app.notion.com/p/…` 은
      워크스페이스 멤버만 열려서 심사자가 못 봅니다 (`docs/legal/README.md` 의 경고와 같은 함정).
      **그 페이지에 신고·차단 안내도 함께 적으세요** — 지침 1.2 의 요건 5(개발자 연락처
      게시)를 이 한 페이지로 겸할 수 있습니다.
- [ ] **Privacy Policy URL** — ✅ 이미 있습니다. `src/lib/legal.ts` 의 `PRIVACY_URL` 과
      **같은 주소**를 넣으세요.
- [ ] **심사 노트 + 데모 계정 2개** — 이 앱은 RLS 가 전부 `to authenticated` 라 **로그인 없이는
      아무것도 안 보입니다.** 이메일+비밀번호 계정을 반드시 제공하세요.
      **1개로는 부족합니다** — 신고·차단은 남의 게시물에만 되므로, 심사자가 그 흐름을 밟으려면
      **같은 모임에 있고 서로의 후보가 보이는 계정 둘**이 필요합니다.
  - A(심사자용) · B(신고·차단 대상역) 둘 다 이메일+비밀번호로 만들고 같은 모임에 넣을 것
  - **B 가 올린 후보가 최소 하나** 있어야 A 가 신고·차단을 시연할 수 있음
  - 마감 처리가 **1분 주기 cron** 이므로, 심사자가 확정까지 볼 수 있게 마감이 가까운
    정하기를 하나 만들어 두고 그 사실을 노트에 적을 것
  - 초대코드로 참여하는 흐름을 볼 수 있게 코드도 함께 적을 것
  - **신고·차단 경로를 노트에 그대로 적을 것** (0장 「지침 1.2 대응」 표의 화면 경로):
    신고 = 정하기 → 후보 카드 ⋯ → 「신고하기」 /
    차단 = 모임 정보 → 멤버 ⋯ → 「차단하기」 /
    차단 해제 = 마이 → 「차단한 사용자」(`app/blocked.tsx`) /
    계정 삭제 = 마이 → 「회원 탈퇴」
  - 답변 원고 · 보내는 경로(해결 센터) · Notes 필드용 축약본은 전부
    **`docs/appstore-review-reply.md`** 에 있습니다. **해결 센터 답장은 이번 라운드
    심사자만 보므로, 같은 내용을 App Review Information 의 Notes 에도 넣어야 합니다**

---

## 5. App Privacy (개인정보 라벨)

`docs/legal/privacy.md` 를 라벨 어휘로 옮긴 것입니다. **문서와 라벨이 어긋나면 지적받습니다.**

| 라벨 항목 | 수집? | 근거 |
| --- | --- | --- |
| 연락처 정보 — 이메일 | ✅ | 이메일 가입 · Apple(비공개 릴레이 포함) |
| 연락처 정보 — 이름 | ✅ | 닉네임 (`profiles.nickname`) |
| 사용자 콘텐츠 — 사진 | ✅ | 프로필 사진 · 모임 대표 이미지 (`avatars` · `group-images` 버킷) |
| 사용자 콘텐츠 — 기타 | ✅ | 모임 · 정하기 · 후보 · 일정 · **신고 내용(사유 · 설명 · 게시물 사본) · 차단 목록** |
| 식별자 — 기기 ID | ✅ | Expo 푸시 토큰 (`push_tokens`) |
| **위치** | ❌ | `package.json` 에 `expo-location` 없음. 좌표는 카카오로 **전송되지 않습니다** |
| **광고 식별자 · 분석(Analytics)** | ❌ | 광고 SDK 도, 이용자 행동을 재는 분석 SDK 도 없음 |
| 진단 — 충돌 데이터 | ✅ | Sentry. **「신원과 연결 안 됨」 · 추적 아님** |
| 진단 — 성능 데이터 | ✅ | Sentry. **「신원과 연결 안 됨」 · 추적 아님** |
| 진단 — 기타 진단 데이터 | ✅ | Sentry — 앱/OS 버전 · 기기 모델 · 화면 기록(글자·이미지 전면 마스킹). **「신원과 연결 안 됨」 · 추적 아님** |
| 추적(App Tracking Transparency) | ❌ | 제3자와 연결하지 않으므로 ATT 프롬프트 불필요 |

> **진단 세 행을 「신원과 연결 안 됨」으로 채울 수 있는 근거**는 `Sentry.init` 의
> `sendDefaultPii: false` 와 **`Sentry.setUser` 를 부르는 곳이 없다는 것** 둘뿐입니다.
> 어느 하나라도 바뀌면 라벨을 **「신원과 연결됨」으로 고쳐야 합니다**
> (`docs/legal/README.md` 대조표 · `docs/legal/privacy.md` 1-4).
>
> ⛔ **앞 라운드에 "no analytics SDKs, and no tracking" 이라고 답한 이력이 있습니다.**
> 진단 행을 켜면서 `docs/appstore-review-reply.md` 를 정정하지 않으면 **같은 심사자 큐에서
> 앞뒤가 안 맞습니다.** (정정 완료 — 3장 5·6절)

- [ ] **계정 삭제 — 「지원함」으로 표시합니다.** 「마이」 탭의 회원 탈퇴가 있습니다
      (`20260818071220_delete_account.sql` · `authStore.deleteAccount`). 2022년부터 계정을
      만들 수 있는 앱은 **앱 안에서 삭제할 수 있어야** 합니다.
- [x] ~~카카오 이메일 불일치~~ — **`privacy.md` 가 맞습니다.** 원격 `auth.identities` 의
      kakao 행 `identity_data` 에 `email` 이 실제로 들어 있고, `README.md` 「3-1」 의
      동의항목 표도 `account_email` **필수 동의**로 적혀 있습니다. 라벨은 **이메일 수집**으로
      채우면 됩니다. (낡았던 것은 `PROGRESS.md` 체크리스트의 「사용 안 함」 한 줄이고
      정정했습니다.)
- [ ] ⚠️ **Apple 을 비공개 릴레이로 가입한 사람은 별도 계정이 됩니다.** 같은 이메일이면
      Supabase 가 Apple·카카오 identity 를 **한 계정으로 자동 연결**하는데(실제로 그렇게
      묶인 계정을 확인했습니다), 릴레이 주소는 카카오 이메일과 다르므로 묶이지 않습니다.
      라벨과 무관하지만 **심사 노트의 데모 계정 안내**와 문의 대응에 영향이 있습니다.

---

## 6. TestFlight → 제출 → 그다음

### TestFlight 는 둘이고, 심사가 붙는 쪽은 하나뿐입니다

| | 내부 테스팅 | 외부 테스팅 |
| --- | --- | --- |
| 대상 | App Store Connect **팀원** 100명까지 | 10,000명까지 (이메일 초대 · 공개 링크) |
| **Beta App Review** | **없음** | **있음** — 그 버전의 **첫 빌드만**, 보통 24시간 내 |
| 언제 쓸 수 있나 | 빌드 처리 끝나는 대로 (5~30분) | 심사를 통과한 뒤 |

**Beta App Review 는 App Store 심사와 다른 큐입니다.** 0장의 2.1 반려가 걸려 있어도
TestFlight 는 막히지 않습니다. 계정 소유자는 이미 팀원이므로, **본인이 실기기에서
확인하는 데에는 기다릴 것이 없습니다.**

### 지금 남은 순서

DB 는 반영됐고(0장 「해결된 것」) 빌드만 남은 상태에서 출발합니다.

- [ ] eas-cli 갱신(18.4.0 → 23.x) 후 `eas login`.
- [ ] **`EXPO_PUBLIC_*` 세 개가 EAS 환경변수에 있는지 확인** — 3장의 경고를 다시 보세요.
      빠뜨리면 `SetupNeeded` 화면만 뜨는 앱이 올라가는데 **빌드는 성공합니다.**
- [ ] `eas build --platform ios --profile production` → `eas submit --platform ios`.
- [ ] **TestFlight 내부 테스팅으로 실기기 확인.** 시뮬레이터에서 확인 불가능한 것들:
      푸시 발송, Apple 로그인, 카카오 로그인·장소 검색(Edge Function 경유),
      그리고 **신고 · 차단 · 차단 해제 · 로그인 동의 체크박스**(오늘 올라간 것들).
- [ ] 데모 계정 2개 — 같은 모임, **B 가 후보 하나 등록**(4장 참고).
- [ ] 1.0 버전에 새 빌드 선택 → App 심사 정보에 Notes · 데모 계정 → **재제출**.
- [ ] 해결 센터에 답장 (`docs/appstore-review-reply.md` 3장).
- [ ] 다음 버전에서 올릴 것은 `app.json` 의 **`version` 하나**입니다(사용자에게 보이는 번호).
      `buildNumber` 는 `autoIncrement` 가 알아서 올립니다.
- [ ] 또 반려되면 Resolution Center 에 이유가 옵니다. 고치고 **빌드를 다시 올려야** 합니다
      (메타데이터만 문제면 메타데이터만 고쳐 재제출).

> 약관·처리방침을 고칠 때의 규칙은 그대로입니다 — `docs/legal/*.md` 를 먼저 고쳐
> 커밋하고 **같은 Notion 페이지**를 갱신하세요. 페이지를 새로 만들면 주소 끝의 해시가
> 바뀌어 **스토어 콘솔에 등록한 URL 과 앱 안의 링크가 동시에 죽습니다**
> (`docs/legal/README.md`).
