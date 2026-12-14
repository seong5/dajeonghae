# Sentry 도입 절차

> 릴리스 빌드에서 **무슨 일이 나는지 보는 눈**을 붙이는 절차입니다.
> `docs/release-ios.md` 가 **심사에 제출하는 법**이라면, 이 문서는 **에러를 관측하는 법**입니다.
>
> **어디까지 됐는지는 `PROGRESS.md` 를 보세요.** 이 문서는 절차와 근거만 답니다.
>
> 상태 표기: ✅ 이미 되어 있음 · ⚠️ 주의해야 함 · ⛔ 모르고 하면 사고

---

## 왜 필요한가

지금 **릴리스 빌드에는 관측 수단이 하나도 없습니다.**

| 무엇 | 지금 상태 | 근거 |
| --- | --- | --- |
| JS 에러를 잡는 곳 | **없음** — 흰 화면이나 즉시 종료, 기록도 안 남음 | `ErrorBoundary` · `componentDidCatch` · `ErrorUtils.setGlobalHandler` 저장소 전체 **0건** |
| 진단 로그 | **릴리스에서 전부 삭제됨** | `babel.config.js:21-23` 이 `console.log/warn/info` 제거 |
| 앱 번들에 남는 로그 | **0건** | 앱 코드의 진단 로그 42건이 전부 `console.warn` (`console.error` 12건은 Edge Function 쪽이라 번들 밖) |

실사용자 22명이 쓰는 앱에서 무슨 일이 나는지 볼 방법이 없습니다.

> `.github/ISSUE_TEMPLATE/bug_report.md:56` 에 **「Sentry 이슈:」 칸이 이미 있습니다.**
> 도입을 전제하고 만들어 둔 유령 필드입니다.

**정해진 방침**

- 무료(Developer) 플랜 안에서 최대한 활용
- **`Sentry.setUser` 는 쓰지 않는다** (이용자 식별자를 붙이지 않음)
- 법적·심사 문서 개정까지 포함

**무료 한도** — 에러 5k/월 · 스팬 5M/월 · 리플레이 50/월 · 로그 5GB/월 ·
크론 1 · 업타임 1 · 보존 30일 · 좌석 1.
사용자 22명 규모에서 조일 것은 **리플레이 50건** 하나뿐이라, 거기만 아껴 쓰면
나머지는 마음껏 켜도 됩니다.

> ⚠️ **리플레이는 처음 석 달 동안 안 조입니다.** 신규 가입자에게 **첫 3개월 5,000/월**을
> 주기 때문입니다. 그 뒤 **50/월로 떨어지는데 알려 주지 않습니다** — 쓰던 대로 두면
> 어느 날부터 리플레이가 조용히 안 쌓입니다.
> 3개월째에 `replaysOnErrorSampleRate` 를 손볼 것 (2-5 · 10장 8번).

---

## 0. 붙이기 전에 알아야 할 것

절차보다 이게 먼저입니다. **셋 다 모르고 시작하면 되돌리는 데 시간이 더 듭니다.**

### ⛔ 0-1. 이 저장소는 「분석 SDK 를 쓰지 않는다」를 다섯 곳에서 약속했었습니다

그중 하나는 **애플에 이미 서면으로 제출한 답변**입니다.
**다섯 곳 모두 개정했습니다**(8장). 아래 표는 **왜 고쳐야 했는지의 근거**로 남깁니다 —
Sentry 설정을 바꿀 때 같이 봐야 할 자리이기도 합니다.

| 위치 | 적혀 있던 것 |
| --- | --- |
| `docs/appstore-review-reply.md` 3장 6절 | *"There are no in-app purchases, no subscriptions, no advertising, **no analytics SDKs, and no tracking.**"* |
| `docs/legal/privacy.md` 1-5 | 「광고·분석 도구를 **하나도** 쓰지 않습니다」 |
| `docs/legal/privacy.md` 1-5 끝 | 「**기기 모델명**이나 광고 ID 를 저장하지 않습니다」 |
| `docs/legal/README.md` 대조표 | 위치·광고 식별자 미수집의 **근거 = "package.json 에 분석 SDK 없음"** |
| `docs/release-ios.md` 5장 | App Privacy 라벨 「광고 식별자 · 분석 ❌」 |

Sentry 는 기본 설정에서 **기기 모델 · OS 버전 · 메모리 · 배터리**를 수집하므로
「기기 모델명을 저장하지 않습니다」는 **문구 수정 없이는 허위 기재**가 됩니다.

엄밀히 Sentry 는 analytics 가 아니라 crash reporting 이지만, **애플의 App Privacy
분류에서는 「진단」 데이터 수집**입니다. 신규 개발자 계정이라 이미 지침 2.1 로 한 번
반려된 이력이 있어(`PROGRESS.md:4`), 이전 라운드 답변과 새 라벨이 어긋나면
같은 심사자 큐에서 다시 자료 요구를 받을 수 있습니다.

**→ 문서 개정이 선택이 아니라 필수인 이유입니다** (아래 8장).
같은 이유로, **수집 범위를 바꾸면 문서도 반드시 같이 고쳐야 합니다.**
연동 규칙은 `docs/legal/README.md` 대조표에 넣어 뒀습니다.

### ⛔ 0-2. `npx expo install` 이 낡은 버전을 깝니다

Expo SDK 57 이 고정한 버전은 **`@sentry/react-native@~7.11.0`**(2026-01-29)입니다.

RN ≥ 0.86 에서 `performance.timeOrigin` 이 부정확해 **iOS 에서 로그와 스팬이 조용히
버려지는 버그**가 `8.25.0`(2026-09-03)에서 고쳐졌습니다. 이 앱은 RN 0.86.3 입니다.

→ **`@sentry/react-native@8.27.0` 을 직접 지정**합니다 (3장).

**이건 다운그레이드가 아니라 업그레이드입니다.** 헷갈리기 쉬운 자리라 적어 둡니다.

| | 버전 | 날짜 |
| --- | --- | --- |
| Expo 고정판 | `7.11.0` | 2026-01-29 |
| 7.x 라인의 **마지막** | `7.13.0` | 2026-02-12 |
| — RN 0.86 출시 — | | 2026-06-30 |
| RN 0.86 대응 수정 | `8.25.0` | 2026-09-03 |

**7.x 라인은 RN 0.86 보다 넉 달 먼저 끝났습니다.** 어떤 7.x 도 이 수정을 담을 수 없고,
**Expo 를 올려도 마찬가지**입니다 (SDK 57 이 이미 최신 stable 이고, 고정값이 낡은 건
Sentry 가 메이저를 8 로 올린 뒤 `bundledNativeModules.json` 이 죽은 7 라인을 가리키고
있어서입니다).

> ✅ **호환성은 이미 성립합니다.** `8.27.0` 의 peerDependencies 가 `expo >=49.0.0` ·
> `react-native >=0.65.0` 이고, 이는 `7.11.0` 과 **완전히 같습니다.**
> Sentry 쪽이 Expo 57 / RN 0.86.3 을 명시적으로 허용하므로 `npm install` 단계에서
> 충돌할 것이 없습니다 — 이 패키지에 한해서는 `.npmrc` 의 `legacy-peer-deps=true` 가
> 가리고 있는 것도 없습니다.
>
> 그래도 설치 후 `npm ls @sentry/react-native` 로 **실제 버전은 눈으로 확인**하세요.
> 되돌림을 막는 것은 3장의 `expo.install.exclude` 입니다.
>
> Expo 가 목록에 아직 두고 있는 **`sentry-expo` 는 쓰지 마세요.** 구식 경로입니다.

### ⛔ 0-3. 프로덕션에 `console.*` 이 하나도 없습니다

`babel.config.js:12-23` 이 릴리스에서 `console.log/warn/info` 를 지웁니다.
그 주석에 이유가 적혀 있습니다 — *「사용자·그룹 UUID 와 PostgREST 의 error.hint 가
들어 있고, 기기 버그리포트나 adb 로 읽힙니다」*.

여기서 두 가지가 따라옵니다.

1. **Sentry 의 console 브레드크럼이 프로덕션에서 텅 빕니다.** 후킹할 호출 자체가 없습니다.
2. 더 큰 문제 — 스토어들은 원인을 `console.warn` 에만 남기고 **사용자용 한국어 문구로
   바꿔서 throw** 합니다 (`throw new Error(...)` 94건).
   그대로 두면 Sentry 에 **「정하기를 불러오지 못했어요」 같은 한국어 문자열만 쌓이고
   원인은 사라집니다.**

**이것이 이 도입의 핵심 설계 과제입니다** (아래 6장).

> ⚠️ **긴장 관계가 있습니다.** babel 이 로그를 지우는 이유가 「UUID·hint 가 새어서」인데,
> 같은 데이터를 Sentry 로 보내면 **기기에 남기길 거부한 것을 제3자에게 보내는 셈**입니다.
> 6장에서 보낼 것과 가릴 것을 명시적으로 나눕니다.

---

## 1. 되돌릴 수 없는 결정 — 데이터 저장 지역 → **US**

**조직 생성 시 한 번만 고르고 영원히 못 바꿉니다.** 바꾸려면 조직을 새로 만드는 수밖에 없습니다.
선택지는 **US(미국)와 EU(독일 프랑크푸르트) 둘뿐**입니다 — **한국 리전은 없습니다.**

**US 로 정했습니다.** 이유는 고지해야 할 국가가 늘지 않는다는 것입니다.
`privacy.md` 4장에 이미 **Expo(미국)** 행이 있어서, US 를 고르면 국외 이전 국가가
「미국」 하나로 유지됩니다. EU 를 고르면 미국·독일 둘이 됩니다.

> 국내 저장이 법으로 강제되지는 않습니다. 개인정보보호법 제28조의8 이 요구하는 것은
> **고지와 동의**이고, 그건 US·EU 어느 쪽이든 같습니다.
> (본체 데이터는 Supabase **서울 리전**에 그대로 있습니다.)

---

## 2. 콘솔에서 할 일

여기까지가 **사람이 손으로 하는 부분**입니다. 3장부터는 코드입니다.

### ⛔ 2-1. 가입과 조직 생성 — 되돌릴 수 없는 선택이 여기 있습니다

1. `sentry.io/signup`
2. **Create a New Organization** 화면의 **Data Storage Location** 드롭다운 → **US**
3. 만든 뒤 **Organization Settings 에서 지역을 눈으로 확인**

**US 인 이유는 1장에 있습니다.** 한 번 고르면 못 바꾸고, SaaS 에는 US → EU 이전 수단
자체가 없습니다 — 바꾸려면 조직을 새로 만드는 수밖에 없습니다.

### 2-2. 프로젝트 생성

플랫폼 **`React Native`**, 프로젝트 이름이 그대로 slug 가 됩니다 (`dajeonghae`).

**Products** 는 5장 `Sentry.init` 과 맞춰 고릅니다.

| 항목 | 선택 | 대응하는 설정 |
| --- | --- | --- |
| Error monitoring | 항상 켜짐 | — |
| Tracing | ✅ | `tracesSampleRate` |
| Logging | ✅ | `enableLogs` |
| Session replay | ✅ | `replaysOnErrorSampleRate` (에러 때만) |
| Profiling | ❌ | 무료 플랜에 없음 (「하지 않기로 한 것」) |
| Application Metrics | ❌ | 쓰지 않음 |

이 체크박스는 **온보딩이 보여 줄 예시 코드만 바꿉니다.** 실제로 무엇이 켜지는지는 5장 코드가 정합니다.

> ⚠️ **온보딩 화면이 보여 주는 설치 명령을 따라하지 마세요.** Expo 고정판(7.11)을
> 깔라고 안내합니다. 설치는 **3장**대로 `8.27.0` 을 직접 지정합니다 (이유는 0-2).

### 2-3. 받아 둘 값 넷

| 값 | 경로 | 앱에 넣어도 되나 |
| --- | --- | --- |
| **DSN** | Settings → Projects → 프로젝트 → **Client Keys (DSN)** | ✅ 공개값입니다 |
| **organization slug** | Settings (Organization Settings) | ✅ |
| **project slug** | Settings → Projects | ✅ |
| **Organization Auth Token** | Settings → **Developer Settings → Auth Tokens** | ⛔ **절대 안 됩니다** |

> ⚠️ **Auth Token 은 만든 직후 한 번만 보입니다.** 놓치면 다시 발급해야 합니다.
> 소스맵 업로드용이고, 목적지는 `.env` 가 아니라 **EAS 환경변수**입니다 (4-3).

### ⭐ 2-4. 개인정보 설정 — 방침에 이미 공개한 약속입니다

처리방침 1-4 에 **「IP 주소도 저장하지 않도록 설정했습니다」** 를 이미 게시했습니다.
**콘솔에서 막지 않으면 그 문장이 거짓이 됩니다.**

Settings → **Security & Privacy**. **조직과 프로젝트 양쪽에 같은 항목이 있으니 둘 다** 보세요.

| 항목 | 어떻게 | 왜 |
| --- | --- | --- |
| **Prevent Storing of IP Addresses** | **켜기** | 코드의 `sendDefaultPii: false` 와 **서버에서 이중으로**. 처리방침 1-4 의 약속 |
| **Data Scrubber** | 기본 켜짐 — **끄지 마세요** | `password` · `token` · `secret` 류를 서버가 한 번 더 걸러 줍니다 |
| **Additional Sensitive Fields** | **`hint` 추가** | PostgREST 의 `error.hint` 는 `babel.config.js:12-23` 주석이 「데이터 조각이 들어온다」고 지목한 값입니다. 6-1 표에서 ⛔ 로 분류했고, 여기서 서버 쪽 그물을 하나 더 겁니다 |

### 2-5. 쿼터 보호

- **Spike Protection 켜기** — 한 번의 폭주로 월 쿼터를 통째로 태우는 것을 막습니다.
  에러 5k/월이라 버그 하나가 루프를 돌면 하루에 다 씁니다
- **리플레이는 3개월 뒤에 조여옵니다** (위 「왜 필요한가」의 경고).
  달력에 적어 두고 그때 `replaysOnErrorSampleRate` 를 낮추세요

---

## 3. 설치

```bash
npm install @sentry/react-native@8.27.0   # 캐럿 없이 정확히 고정
npm ls @sentry/react-native               # 실제 버전 확인 (0-2 참고)
```

그리고 `package.json` 에 **버전 되돌림 방지**를 같이 넣습니다.

```json
"expo": { "install": { "exclude": ["@sentry/react-native"] } }
```

⚠️ 이게 없으면 누군가 `npx expo install --fix` 를 돌렸을 때 **7.11 로 조용히 내려가고,
앱은 멀쩡히 빌드되면서 에러만 안 올라옵니다.** `@expo/cli` 의 `install/checkPackages.js`
와 `start/doctor/dependencies/validateDependenciesVersions.js` 가 이 목록을 건너뛰므로
`--check` · `--fix` · `expo-doctor` 세 경로가 모두 조용해집니다.

> 마법사(`npx @sentry/wizard`)는 **쓰지 않는 편을 권합니다.**
> 이 저장소는 `metro.config.js` 가 NativeWind 로 감싸여 있고 `babel.config.js` 에
> 순서 제약(`react-native-worklets/plugin` 이 마지막)이 있어, 마법사가 건드리면
> 되돌리기 번거롭습니다.

---

## 4. 빌드 설정

### 4-1. `app.json` — plugins 배열 끝에 추가

```json
[
  "@sentry/react-native/expo",
  { "url": "https://sentry.io/", "organization": "<org-slug>", "project": "<project-slug>" }
]
```

- `app.json` 은 **정적 파일**이라 `process.env` 를 쓸 수 없습니다. 토큰은 환경변수로만 갑니다
- `ios/` 는 `.gitignore:22-24` 로 **추적되지 않습니다** (CNG/prebuild 워크플로).
  **Podfile 을 직접 고치면 안 되고 반드시 이 config plugin 으로** 처리해야 합니다
- plugins 가 바뀌면 **네이티브 재빌드가 필요합니다** (`docs/release-ios.md:142`)

### 4-2. `metro.config.js` — Sentry 직렬화기를 NativeWind **바깥**에

```js
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

const config = getSentryExpoConfig(__dirname);

module.exports = withNativeWind(config, { input: './global.css' });
```

소스맵에 Debug ID 를 박아 스택 트레이스를 심볼화하는 부분입니다.
Hermes 를 쓰므로(`ios/Podfile.properties.json`) `.hbc` 기준 소스맵이 올라갑니다.

### 4-3. 환경변수

| 이름 | 어디에 | 비고 |
| --- | --- | --- |
| `EXPO_PUBLIC_SENTRY_DSN` | **EAS 환경변수 — `production` 에만.** `.env` 에는 넣지 않습니다 | DSN 은 공개값이라 visibility 는 `plaintext` |
| `SENTRY_AUTH_TOKEN` | **EAS 환경변수** (+ `.env.example` 의 「앱에 넣지 마세요」 블록에 안내) | 목적지가 Supabase 시크릿이 **아니라** EAS 입니다 |

```bash
eas env:create --name SENTRY_AUTH_TOKEN --value "<token>" --visibility secret \
  --environment production --environment preview
```

`docs/release-ios.md:165-182` 에 기존 등록 절차가 있습니다.
⚠️ **등록 안 하면 빌드는 성공한 채 소스맵만 조용히 안 올라갑니다.**

**DSN 을 `production` 환경에만 두는 이유 — 실제 이용자만 보기 위해서입니다.**
`!__DEV__` 는 개발 서버만 막습니다. **preview(내부 배포) 빌드와 로컬 Release 빌드는
`__DEV__ === false` 라 그대로 보냅니다.** `eas.json` 의 production 프로필만
`"environment": "production"` 을 쓰므로, DSN 을 거기에만 두면 스토어에 나가는 빌드에만
박히고 나머지는 전부 꺼집니다. 코드 조건이 아니라 **값이 있는 곳**으로 막는 것입니다.

**production 빌드 전에** 등록합니다 — 빌드 시점에 번들에 박히는 값이라 나중에 넣으면
그 빌드에는 없습니다. 데이터가 나가기 시작하는 시점은 이 등록이 아니라 **출시**가 정합니다(9장).

```bash
eas env:create --name EXPO_PUBLIC_SENTRY_DSN --value "<dsn>" --visibility plaintext \
  --environment production
```

`src/lib/env.ts` 를 고칠 때 두 가지:

- **DSN 을 `isConfigured` 판정에 넣지 마세요.** 없으면 Sentry 만 조용히 꺼지면 됩니다.
  넣으면 DSN 이 없을 때 `SetupNeeded` 화면이 엉뚱하게 뜹니다
- Metro 가 빌드 시점에 치환하므로 **`process.env.EXPO_PUBLIC_SENTRY_DSN` 을 통째로**
  적어야 합니다. 동적 접근은 값이 안 들어갑니다 (`src/lib/env.ts:11-15` 주석)

---

## 5. 초기화

`app/_layout.tsx` — `import '../global.css'` 바로 아래, **모듈 최상위**에서.
`env.isConfigured` 분기(`:54-60`)보다 **위**여야 `SetupNeeded` 경로도 계측됩니다.

설정 값과 각 값의 근거는 **`app/_layout.tsx` 의 `Sentry.init` 주석**에 있습니다 —
여기에 옮겨 적으면 한쪽만 고쳐집니다. 고를 때 따진 것만 적습니다.

- `sendDefaultPii: false` · `setUser` 없음 — 이용자 식별자를 붙이지 않는다 (정해진 방침)
- `tracesSampleRate: 1.0` — 스팬 5M/월이라 22명 규모에서는 전부 찍어도 남는다
- 리플레이는 `replaysSessionSampleRate: 0` · `replaysOnErrorSampleRate: 1.0` —
  한도가 50/월이라 에러 때만. **화면 글자·이미지는 전부 가린다**(남의 닉네임·후보 이름)
- `beforeSend` · `beforeSendTransaction` · `beforeBreadcrumb` — 6-2
- `export default Sentry.wrap(RootLayout)` 로 감싼다
- `enabled: !!dsn && !__DEV__` — 끄는 주된 수단은 **DSN 이 production 에만 있는 것**(4-3)이고,
  `!__DEV__` 는 누가 `.env` 에 DSN 을 넣었을 때의 이중 안전장치.
  `src/hooks/usePushRegistration.ts:16-20` 의 「안 되는 환경에서는 조용히 넘어간다」와 같은 결입니다
- DSN 이 없으면 조용히 꺼집니다. `SetupNeeded` 흐름을 건드리지 않습니다

---

## 6. 원인을 잃지 않게 하기 ⭐

**0-3 때문에 이 장을 건너뛰면 Sentry 를 달아도 한국어 문구만 쌓입니다.**

### 6-1. `console.warn` → `src/lib/report.ts`

예전 패턴:

```ts
console.warn('정하기를 불러오지 못했어요', code, message, hint);
throw new Error('정하기를 불러오지 못했어요');
```

`console.warn` 한 줄을 `reportError('정하기를 불러오지 못했어요', error)` 로 바꿨습니다.
개발에서는 **예전과 같은 모양으로** 콘솔에 찍히고(hint 까지), 릴리스에서는 Sentry 로 갑니다.

⚠️ **처음 계획은 「브레드크럼으로」였는데 그걸로는 부족했습니다.** 화면이 스토어의
throw 를 전부 잡아 Alert 으로 바꾸므로 **처리 안 된 예외가 없고, 따라서 이벤트가 생기지
않습니다.** 브레드크럼은 이벤트에 딸려 가는 것이라 이벤트가 없으면 아무도 못 봅니다.
그래서 둘로 나눴습니다.

| 함수 | 언제 | 릴리스에서 |
| --- | --- | --- |
| `reportError` | 원인을 찾아야 하는 실패 — 조회 실패, RPC 실패, `[설정]` 경고 | **이벤트.** `fingerprint: [문구, code]` 로 묶어 루프 하나가 쿼터를 다 쓰지 않게 |
| └ 단, 예상된 실패 | 오프라인(`Network request failed`) · `PGRST303` · Apple 취소 | 브레드크럼만 |
| `reportNote` | 기록만 하면 되는 것 — 옛 사진 정리 실패, 시계 어긋남 재시도 | 브레드크럼 |

**보낼 것과 가릴 것은 babel 주석이 이미 답을 줬습니다.**

| 항목 | 보낼까 | 이유 |
| --- | --- | --- |
| PostgREST `code` (`PGRST116` 등) | ✅ tag | 원인을 가르는 핵심. 개인정보 아님 |
| `message` | ✅ extra | 영어 기술 문구 |
| `hint` | ⛔ | **데이터 조각이 들어옵니다.** babel 주석이 지목한 값 |
| 사용자·그룹 UUID | ⛔ | 같은 이유 |
| 화면 경로 | ✅ | 어디서 났는지 (UUID 는 가려짐) |

### 6-2. 보내기 직전의 그물 — `scrubEvent` · `scrubBreadcrumb`

`report.ts` 를 거치지 않는 것도 있습니다 — 내비게이션 경로(`/group/<id>`),
Supabase 요청 URL 의 `?id=eq.<id>`, Postgres 에러 원문의 `Key (group_id)=(…)`.
그래서 **모든 이벤트·트랜잭션·브레드크럼**을 한 번 더 훑습니다.

- 문자열 안의 UUID → `<uuid>`
- `hint` 키는 삭제 (콘솔의 Global Sensitive Fields 와 이중)
- ⛔ **`debug_id` 는 건드리지 않습니다.** UUID 모양이라 같이 가리면 소스맵이 짝을 못 찾아
  스택이 번들 오프셋으로만 보입니다. `user` 도 SDK 가 넣는 설치 ID(Crash Free Users 집계용,
  우리 식별자 아님)라 둡니다. 제외 목록은 `report.ts` 의 `KEEP`

### 6-3. 삼켜지는 것들 — 어디까지 손댔나

| 패턴 | 처리 |
| --- | --- |
| 스토어·훅·lib 의 `console.warn` | **전부 `reportError` / `reportNote` 로** |
| `src/stores/authStore.ts` `onAuthStateChange` 안의 `setTimeout(… refreshProfile …)` | `.catch(reportError)` 추가 — **타이머 콜백이라 어떤 ErrorBoundary 로도 못 잡는 자리** |
| 화면의 `.catch(() => undefined)` · `catch {}` | **그대로.** 스토어가 이미 보고했으므로 여기서 또 보내면 이중 보고 |
| 경고 없이 던지는 `throw new Error(…)` | 그대로. 대부분 입력 검증 문구(「이름을 적어 주세요」)라 보고할 대상이 아님 |

## 7. 빌드와 소스맵

- **OTA 를 안 씁니다** (`app.json` 에 `updates`·`runtimeVersion` 없음, `expo-updates` 미설치)
  → `npx sentry-expo-upload-sourcemaps dist` 같은 수동 업로드가 **필요 없습니다.**
  EAS Build 가 알아서 올립니다
- 안전망으로 `package.json` 에 EAS 라이프사이클 훅을 둘 수 있습니다

  ```json
  "eas-build-on-success": "sentry-eas-build-on-success"
  ```

  EAS 의 eager bundle 과 네이티브 빌드 훅이 어긋나 소스맵이 안 올라가는 사례가 보고돼 있습니다
- `eas.json` 은 `appVersionSource: "remote"` + `autoIncrement: true` 라
  **빌드번호를 EAS 가 정합니다.** Sentry 의 release/dist 는 기본 규칙을 쓰고, 필요하면
  `Constants.expoConfig` 에서 읽습니다 (`src/hooks/usePushRegistration.ts:32-35` 와 같은 패턴)

---

## 8. 문서 개정 ✅

**`.md` 개정은 끝났습니다.** 남은 것은 **같은 Notion 페이지 편집**(수동)과
**고지 기간**입니다. 아래는 무엇을 왜 고쳤는지의 기록입니다.

`docs/legal/README.md:29-31` 의 절차를 따릅니다 —
① `.md` 수정·커밋 → ② 개정 이력 한 줄 → ③ **같은 Notion 페이지 편집**.

> ⛔ **Notion 페이지를 새로 만들면 안 됩니다** (`docs/legal/README.md:35-37`).
> URL 해시가 바뀌면 `src/lib/legal.ts:20-21` 과 스토어 콘솔 링크가 **동시에 죽습니다.**

### 8-1. `docs/legal/privacy.md` — 시행일 2026-09-29 ✅

7일 고지 기준 (8-3). 직전 시행분은 2026-09-02 입니다.

> 이 개정과 함께 **문서 버전 표기를 `v1.2.0` 같은 번호에서 시행일로 바꿨습니다.**
> 이유와 규칙은 `docs/legal/README.md` 의 「버전 규칙」에 있습니다.

| 무엇을 | 왜 |
| --- | --- |
| **1-4 「오류가 났을 때」 신설** (기존 1-4 는 1-5 로) | 자동으로 쌓이는 정보라 1-3(알림)과 같은 층위입니다. 이용자가 만든 1-2 에 끼워 넣으면 성격이 섞입니다 |
| 1-5 「광고·분석 도구를 하나도 쓰지 않습니다」 정정 | 오류 추적은 쓰되 **행태분석은 안 쓴다**로 나눠 적었습니다 |
| 1-5 「기기 모델명을 저장하지 않습니다」 정정 | **오류 진단 목적에 한해** 수집. 광고 ID 부정은 그대로 유지 |
| 2장 목적표 행 분리 | 「문의에 답하고 오류를 고치기」 한 행이 이메일만 가리켰습니다. 문의와 오류를 갈랐습니다 |
| 4장 표를 3열 → **5열**로 (「옮겨지는 항목」·「보관 기간」 추가) + Sentry 행 | 개인정보보호법 제28조의8 이 이전 항목과 보유기간을 요구합니다. 3열로는 Sentry 행을 넣어도 부족했습니다 |
| 5장에 오류 기록 예외 | 「탈퇴하면 지체 없이 파기」와 충돌합니다 — **식별자가 없어 골라 지울 수 없고** 30일 자동 삭제로 갈음합니다 |
| 탈퇴 시 「남는 것」에 오류 기록 추가 | 그 목록이 **닫힌 열거형**이라 자리를 만들지 않으면 거짓말이 됩니다 |

> ✅ `Sentry.setUser` 를 안 쓰기로 해서 **`:141`(이메일은 본인에게만)은 안 건드렸습니다.**
> 탈퇴 시 삭제 요청 의무도 훨씬 가볍습니다.

### 8-2. 그 밖 ✅

| 파일 | 무엇을 |
| --- | --- |
| `docs/legal/README.md` | 대조표의 「분석 SDK 없음」 근거 갱신 + **Sentry 연동 규칙 4건 신설** (식별자 · 마스킹 · 보존기간 · `hint`/UUID). 설정을 바꿀 때 어느 문서를 같이 고쳐야 하는지가 거기 적혀 있습니다 |
| `docs/legal/README.md` | 「시행일 2026-08-25」 고정 서술을 각 문서 머리말을 가리키게 바꿈 — 버전이 오를 때마다 어긋나던 자리입니다 |
| `docs/release-ios.md` | App Privacy 라벨표에 **진단 3행**(충돌 / 성능 / 기타) 추가. 전부 「신원과 연결 안 됨」·추적 아님. 「광고 식별자 · 분석 ❌」 는 유지하고 진단만 분리 |
| `docs/appstore-review-reply.md` | 3장 5절 Third-party services 에 **Sentry 추가**, 6절의 **"no analytics SDKs, and no tracking" 정정** — analytics 는 여전히 없고 crash reporting 만 쓴다로 |

- `docs/appstore-review-reply.md` 4장(Notes 축약본)의 *"no ads, and no tracking"* 은
  **고치지 않았습니다.** ATT 가 말하는 tracking 은 광고 식별자나 제3자 데이터 결합을
  뜻하고, 식별자 없는 crash reporting 은 거기 해당하지 않습니다.
- `src/lib/legal.ts:32` 의 `TERMS_VERSION` 은 **`terms.md` 전용**이라 올리지 않았습니다.
  알림 `kind` 를 안 늘리므로 `terms.md` 제11조도 그대로입니다.

### ⚠️ 8-3. 기존 22명 — 노션 공지로 갈음합니다

`src/stores/authStore.ts:355` 는 `terms_agreed_at` 이 **이미 있으면 영원히 다시 쓰지 않습니다.**
재동의·재고지 화면이 없어서, 버전을 올려도 기존 이용자는 `1.1.0` 인 채 남습니다.

마이그레이션 주석(`supabase/migrations/20260902060200_terms_consent.sql`)이
*「스토어 출시 전이라 실사용자가 없다」* 를 전제로 백필을 생략했는데,
**그 전제는 이미 깨졌습니다** (프로필 22개).

**정해진 것** — 앱 내 재고지 모달을 만들지 않고 **공개 페이지 갱신으로 갈음합니다.**
근거는 방침 본문입니다 (`privacy.md` 9장):

> 내용을 바꿀 때는 시행일 **7일 전부터 앱 안이나 공지 페이지에 알립니다.**
> 이용자에게 불리한 변경은 **30일 전**에 알립니다.

- **「공지 페이지」가 고지 수단으로 이미 명시**돼 있어, 노션 갱신이 약속한 수단에 맞습니다.
- 처음에는 「국외 이전 사업자가 하나 늘었다」를 **불리한 변경으로 볼 여지가 커서 30일**
  (시행일 2026-10-19)을 잡았습니다.
- ⚠️ **2026-09-22 에 7일(시행일 2026-09-29)로 앞당겼습니다.** Sentry 를 넣은 업데이트를
  바로 제출하기로 해서입니다. 7일은 날짜를 바꾼 공지를 다시 올린 9/22 부터 셉니다
  (9/19 첫 공지부터 세면 9/26 이지만, 바뀐 날짜까지 알린 시점을 기준으로 삼아야 다툼이 적습니다).
  **남는 위험** — 같은 9장이 「불리한 변경은 30일」이라 적고 있어, 국외 이전 추가를
  불리한 변경으로 보는 해석이 나오면 7일은 모자랍니다. 출시 일정을 위해 받아들인 위험입니다.
- ⚠️ **한계는 남습니다.** 이용자가 직접 열어 보지 않으면 모릅니다.
  재고지 모달은 필요해지면 **별도 작업**입니다.

---

## 9. 순서

**문서가 먼저입니다** — 데이터가 나가기 전에 고지가 끝나 있어야 합니다.

1. ✅ Sentry 설정 확정 (5·6장의 수집 범위) — 문서에 쓸 「수집 항목」이 여기서 정해짐
2. ✅ `.md` 개정 → 커밋 → **같은 Notion 페이지 편집** (편집은 수동)
3. 고지 기간 — 시행일 **2026-09-29** 까지 (8-3). Notion 처리방침의 시행일·예고 배너도 같은 날짜로
4. ✅ **콘솔 작업 (2장)** — 조직·프로젝트 생성, 값 넷 확보, **개인정보 설정(2-4)**.
   여기까지 사람이 손으로 합니다 (2026-09-22. **Spike Protection(2-5)은 아직**)
5. ✅ 코드 작업 (3~7장) — **그동안 DSN 없이 꺼둔 채** 진행. 데이터가 안 나가므로 병행 가능
6. ✅ **EAS `production` 에 `EXPO_PUBLIC_SENTRY_DSN` 등록** (4-3) — 빌드 전에.
   `eas env:list production` 으로 확인됨
7. `release-ios.md` 라벨표는 갱신됨 → **App Store Connect 의 App Privacy 재신고**
8. production 빌드 → **「이 버전을 수동으로 출시」로 제출** → ⛔ **시행일(9/29) 이후에 출시.**
   코드에 날짜 조건을 넣지 않고 이 버튼 하나로 막습니다

> ⚠️ **출시 버튼이 막는 것은 「일반 이용자」까지입니다.** DSN 이 `production` 환경에 있는 한
> **TestFlight 빌드와 심사자 기기에서는 이벤트가 나갑니다** — `enabled` 조건은
> `!!dsn && !__DEV__` 뿐이라 둘 다 `__DEV__ === false` 입니다. 10장의 검증은 애초에
> 그 사실에 기대고 있습니다(production 빌드가 아니면 확인할 수 없음).
> 고지 기간 중에 앱을 만지는 사람이 **내부 테스터와 심사자뿐**이라 받아들인 것이지,
> 데이터가 안 나가는 것이 아닙니다.

> **왜 꺼둔 채로 먼저 붙이나** — 배포가 깨질 만한 요소(네이티브 pod · metro 직렬화기)가
> 전부 5번에 몰려 있는데, DSN 이 없으면 `Sentry.init` 이 비활성이라 **데이터가 한 건도
> 나가지 않습니다.** 빌드 위험을 법무와 분리해 단독으로 검증할 수 있습니다.

---

## 10. 검증

테스트 러너도 린터도 없으므로 아래로 확인합니다.

| # | 확인할 것 | 어떻게 |
| --- | --- | --- |
| 1 | 타입 | `npm run typecheck` |
| 2 | **설치 버전** | `npm ls @sentry/react-native` 가 `8.27.0` 인지, `package.json` 에 `expo.install.exclude` 가 있는지 (0-2 · 3장) |
| 3 | 이벤트 수신 | **production 빌드만 보내므로** 개발 빌드로는 확인할 수 없습니다. production 빌드를 TestFlight 로 받아 일부러 실패를 내고 대시보드에 뜨는지. 오프라인 실패는 브레드크럼이라 이벤트가 안 생기니, 권한 오류처럼 뜻밖의 실패를 내야 합니다. 개발 중에는 대신 콘솔에 `reportError` 가 예전 모양으로 찍히는지 봅니다 |
| 4 | ⭐ **소스맵 심볼화** | EAS 프로덕션 빌드 → 일부러 에러 → 스택이 **`planStore.ts:401` 처럼 파일·줄로** 보이는지. 축약된 번들 오프셋만 보이면 소스맵이 안 올라간 것 |
| 5 | 꺼진 경로 | DSN 없이(개발·preview) 앱이 평소처럼 뜨는지. `SetupNeeded` 가 뜨면 `isConfigured` 판정에 DSN 을 잘못 넣은 것. 대시보드의 environment 가 `production` 하나뿐인지도 |
| 6 | **리플레이 마스킹** | 리플레이 하나를 열어 **닉네임·후보 이름·그룹 이름이 가려졌는지 눈으로.** 남의 개인정보가 찍히는 자리라 꼭 봐야 함 |
| 7 | ⭐ **콘솔 설정 실효** | 이벤트 하나를 열어 **IP 주소·UUID·`hint` 가 안 들어갔는지** raw payload 로 확인. 2-4 를 켰다고 믿지 말고 실제로 안 오는지 볼 것 — 처리방침 1-4 가 이용자에게 약속한 내용입니다 |
| 8 | 쿼터 | 며칠 뒤 소모량 확인. **리플레이는 3개월째에 50/월로 떨어집니다** — 그때 `replaysOnErrorSampleRate` 를 낮춤 |

---

## 11. 무료 한도에 남는 것 (선택)

「최대한 활용」 기준으로 보면 **크론 1개 · 업타임 1개**가 남습니다.
앱이 아니라 서버 쪽이라 별도 작업이지만, 이 서비스에서는 값이 큽니다.

- **크론 모니터 → `resolve_due_plans()`** — 매분 도는 이 잡이 멈추면
  **정하기가 영영 확정되지 않습니다.** 서비스의 심장인데 지금은 멈춰도 알 방법이 없습니다
- **업타임 모니터 → `kakao-search` Edge Function** — 장소 검색이 죽으면 후보 등록이 막힙니다

둘 다 DB·Edge Function 을 건드리므로 앱 작업과 **분리해서** 판단하세요.

---

## 하지 않기로 한 것

| 무엇 | 왜 |
| --- | --- |
| `Sentry.setUser` | 라벨의 「신원과 연결됨」을 피하고, 탈퇴 시 삭제 의무를 지지 않기 위해 |
| 프로파일링 | 무료 플랜에 없음 (유료) |
| 재동의 모달 | **노션 공지로 갈음하기로 결정.** `privacy.md` 9장이 「공지 페이지」를 고지 수단으로 인정합니다 (8-3) |
| `sentry-expo` | 구식 경로 |
| `@sentry/wizard` | NativeWind·worklets 순서 제약을 건드릴 수 있음 (3장) |
