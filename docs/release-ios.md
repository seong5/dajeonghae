# App Store 출시 절차 (iOS)

> 스토어에 올리기까지 무엇을 어떤 순서로 해야 하는지 모아 둔 문서입니다.
> `README.md` 는 **개발 환경을 연결하는 법**이고, 이 문서는 **심사에 제출하는 법**입니다.
>
> 상태 표기: ✅ 이미 되어 있음 · ⚠️ 손봐야 함 · ⛔ 해결 전에는 제출하면 안 됨

---

## 0. 지금 제출하면 반려되는 것

절차보다 이게 먼저입니다. **아래가 남아 있는 한 빌드를 올려도 심사에서 돌아옵니다.**

| ⛔ | 무엇 | 근거 | 심사 지침 |
| --- | --- | --- | --- |
| 1 | **장소 검색이 502.** `KAKAO_REST_API_KEY` 시크릿이 없습니다 — 핵심 기능이 죽은 상태 | `supabase/functions/kakao-search/index.ts:135` | 2.1 |
| 2 | **푸시가 한 번도 발송된 적 없습니다.** `dispatch-notifications` 미배포 + `private.runtime_config` 비어 있음 | `PROGRESS.md` 「푸시 · 기타」 | — (스토어 설명과 어긋남) |
| 3 | **Supabase Redirect URLs 에 `exp://**` 가 남아 있습니다.** Expo Go 개발용 | `README.md` 「3-1. 카카오 로그인」 | — (보안) |

⛔1 은 **아직 한 번도 눌러 보지 않은 상태**입니다 — `function_edge_logs` 에 `kakao-search`
호출 기록이 0건입니다. 시크릿을 넣은 뒤 **실기기에서 후보 등록 → 장소 검색을 한 번**
해 보고, 로그에 200 이 찍히면 이 줄을 지우세요.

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
- [ ] `supabase` CLI — 아직 미설치입니다. `secrets set` 은 대시보드로도 되지만
      Edge Function 배포(⛔5)에는 필요합니다.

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
- [ ] `npm i -g eas-cli` — 설치된 것이 **18.4.0**, 최신은 23.0.0. SDK 57 이라 올려 두세요.
      그다음 `eas login` (지금 로그인 안 돼 있습니다).
- [ ] 자격증명은 EAS 가 만들고 보관합니다: 배포 인증서 · 프로비저닝 프로파일 ·
      **APNs 키**(푸시). 애플 개발자 계정으로 로그인하면 대화형으로 처리됩니다.
- [ ] **`EXPO_PUBLIC_*` 세 개를 EAS 환경변수로 등록하세요.** Metro 가 **빌드 시점에** 값을
      치환하므로(`src/lib/env.ts`), 로컬 `.env` 는 클라우드 빌드에 올라가지 않습니다.
      빠뜨리면 `env.isConfigured === false` 가 되어 **설치하자마자 `SetupNeeded` 안내
      화면만 뜨는 앱**이 스토어에 올라갑니다. **빌드는 그래도 성공하므로 조용히 지나갑니다.**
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
- [ ] **스크린샷** — 6.9" iPhone(1320×2868) 이 필수. iPad 는 2장 「`supportsTablet`」 결정에 따름.
- [ ] **Support URL 이 필수인데 아직 없습니다.** 약관·처리방침처럼 Notion 페이지를 하나 더
      만들어 문의 이메일(`greenbi0852@gmail.com`)을 안내하는 것이 가장 빠릅니다.
      ⚠️ **반드시 `…notion.site/…` 공개 주소**여야 합니다 — 편집용 `app.notion.com/p/…` 은
      워크스페이스 멤버만 열려서 심사자가 못 봅니다 (`docs/legal/README.md` 의 경고와 같은 함정).
- [ ] **Privacy Policy URL** — ✅ 이미 있습니다. `src/lib/legal.ts` 의 `PRIVACY_URL` 과
      **같은 주소**를 넣으세요.
- [ ] **심사 노트 + 데모 계정** — 이 앱은 RLS 가 전부 `to authenticated` 라 **로그인 없이는
      아무것도 안 보입니다.** 이메일+비밀번호 계정을 반드시 제공하세요. 그리고:
  - 그룹이 이미 있고 진행 중인 「정하기」가 있는 계정일 것
  - 마감 처리가 **1분 주기 cron** 이므로, 심사자가 확정까지 볼 수 있게 마감이 가까운
    정하기를 하나 만들어 두고 그 사실을 노트에 적을 것
  - 초대코드로 참여하는 흐름을 볼 수 있게 코드도 함께 적을 것

---

## 5. App Privacy (개인정보 라벨)

`docs/legal/privacy.md` 를 라벨 어휘로 옮긴 것입니다. **문서와 라벨이 어긋나면 지적받습니다.**

| 라벨 항목 | 수집? | 근거 |
| --- | --- | --- |
| 연락처 정보 — 이메일 | ✅ | 이메일 가입 · Apple(비공개 릴레이 포함) |
| 연락처 정보 — 이름 | ✅ | 닉네임 (`profiles.nickname`) |
| 사용자 콘텐츠 — 사진 | ✅ | 프로필 사진 · 모임 대표 이미지 (`avatars` · `group-images` 버킷) |
| 사용자 콘텐츠 — 기타 | ✅ | 모임 · 정하기 · 후보 · 일정 |
| 식별자 — 기기 ID | ✅ | Expo 푸시 토큰 (`push_tokens`) |
| **위치** | ❌ | `package.json` 에 `expo-location` 없음. 좌표는 카카오로 **전송되지 않습니다** |
| **광고 식별자 · 분석** | ❌ | 분석 SDK 없음 |
| 추적(App Tracking Transparency) | ❌ | 제3자와 연결하지 않으므로 ATT 프롬프트 불필요 |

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

- [ ] **TestFlight 내부 테스트로 실기기에서 확인.** 시뮬레이터에서 확인 불가능한 것들:
      푸시 발송, Apple 로그인, 카카오 로그인·장소 검색(Edge Function 경유).
- [ ] 「제출용으로 제출」 → 심사 대기.
- [ ] 반려되면 Resolution Center 에 이유가 옵니다. 고치고 **빌드를 다시 올려야** 합니다
      (메타데이터만 문제면 메타데이터만 고쳐 재제출).
- [ ] 다음 버전에서 올릴 것은 `app.json` 의 **`version` 하나**입니다(사용자에게 보이는 번호).
      `buildNumber` 는 `autoIncrement` 가 알아서 올립니다.

> 약관·처리방침을 고칠 때의 규칙은 그대로입니다 — `docs/legal/*.md` 를 먼저 고쳐
> 커밋하고 **같은 Notion 페이지**를 갱신하세요. 페이지를 새로 만들면 주소 끝의 해시가
> 바뀌어 **스토어 콘솔에 등록한 URL 과 앱 안의 링크가 동시에 죽습니다**
> (`docs/legal/README.md`).
