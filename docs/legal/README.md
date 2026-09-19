# 법적 고지 문서

앱의 이용약관과 개인정보 처리방침 **원본**입니다.
Notion 공개 페이지는 이 파일을 붙여넣은 **게시본**입니다.

| 파일 | 문서 | Notion 페이지 (비공개 초안) | 공개 URL |
| --- | --- | --- | --- |
| `terms.md` | 이용약관 | [다정해 이용약관](https://app.notion.com/p/3c0a3d41f82e81839583cf569dc34e97) | <https://lively-sulfur-a39.notion.site/3c0a3d41f82e81839583cf569dc34e97> |
| `privacy.md` | 개인정보 처리방침 | [다정해 개인정보 처리방침](https://app.notion.com/p/3c0a3d41f82e8134b4d6cdb06fdcef82) | <https://lively-sulfur-a39.notion.site/3c0a3d41f82e8134b4d6cdb06fdcef82> |

**두 문서는 발행됐습니다.** 공개 URL 은 위 표의 오른쪽 칸입니다.
현재 버전과 시행일은 **각 문서의 머리말과 개정 이력 표**를 보세요 — 여기에 또 적으면 어긋납니다.
같은 주소가 `src/lib/legal.ts` 의 `TERMS_URL` · `PRIVACY_URL` 에 들어가 있어,
로그인 화면의 약관 줄과 「마이」 탭의 두 메뉴가 눌립니다.

앞으로 문서를 고칠 때는 **이 폴더의 `.md` 를 먼저 고쳐 커밋한 뒤** 같은 Notion 페이지를
갱신하세요. 주소가 바뀌지 않으므로 `legal.ts` 는 손댈 일이 없습니다.

> ⚠️ **편집용 주소(`app.notion.com/p/…`)를 쓰면 안 됩니다.** 위 표의 가운데 칸이 그것이고,
> 워크스페이스 멤버만 열 수 있습니다. 그걸 앱에 넣으면 일반 이용자도 App Store 심사자도
> 문서를 볼 수 없어 **심사 5.1.1 로 반려**됩니다. 필요한 것은 「웹에 게시」 탭에 나타나는
> `<워크스페이스>.notion.site/<제목>-<해시>` 주소입니다.

## 왜 원본을 여기 두나

개인정보 처리방침은 바꿀 때 이전 내용과 변경 사유를 알려야 합니다.
그런데 Notion 은 페이지를 편집하면 이전 본문이 공개적으로 사라져 이력이 남지 않습니다.
**git 커밋이 그 증적을 대신합니다.** 그래서 고치는 순서는 항상 이렇습니다.

1. 이 폴더의 `.md` 를 고치고 커밋한다
2. 문서 끝의 **개정 이력 표**에 한 줄 추가한다
3. Notion 의 **같은 페이지**를 편집해 갱신한다

## Notion 규칙

- **페이지를 지우고 새로 만들지 마세요.** 공개 URL 이 `xxx.notion.site/제목-<해시>` 형태라
  페이지를 새로 만들면 해시가 바뀝니다. 그러면 스토어 콘솔에 등록한 URL 과
  앱 안의 링크가 동시에 죽습니다.
- 이용약관과 개인정보 처리방침을 **각각 별도 페이지**로 공개하세요.
  앱의 「마이」 탭 메뉴가 두 줄로 나뉘어 있습니다.
- 마크다운을 그대로 붙여넣으면 Notion 이 제목 · 목록 · 표를 변환합니다.
  맨 위 `<!-- ... -->` 주석 블록은 **빼고** 붙여넣으세요 — 내부용 메모입니다.

## 채워야 할 자리 — `TODO(운영자)`

코드에서 알 수 없는 값입니다. 발행 전에 전부 채워야 합니다.

| 자리 | 나오는 곳 | 상태 |
| --- | --- | --- |
| 운영자명 | `terms.md` 제1조, `privacy.md` 머리말 | ✅ 신성오 |
| 개인정보 보호책임자 이름 | `privacy.md` 8장 | ✅ 신성오 (운영자 겸임) |
| 문의 이메일 | `privacy.md` 8장 | ✅ greenbi0852@gmail.com |
| 사업자 정보 | — | 해당 없음 — 개인이 운영합니다. 나중에 사업자 등록을 하면 상호 · 대표자 · 등록번호를 약관 말미에 추가하세요 |
| 시행일 | 두 문서의 머리말과 개정 이력 표 | ✅ 2026-08-25 (게시하는 날로 잡음) |
| 공개 URL | 이 파일의 위 표, `src/lib/legal.ts` 의 `TERMS_URL` · `PRIVACY_URL` | ✅ 게시 완료 |

## 초안이 조건부로 쓰인 부분

- **카카오 로그인** — `app/(auth)/login.tsx:66` 의 「카카오로 시작하기」 버튼은 살아
  있지만(`disabled` 인 것은 Apple 쪽입니다), **Supabase 의 Kakao 프로바이더 연동이 아직
  안 되어 있어 실제로는 로그인되지 않습니다.** 초안은 "카카오로 가입" 을 이미 있는 것처럼
  적어 두었고, 연동만 켜면 맞는 서술이 되므로 그대로 둡니다.
  끝내 열지 않기로 하면 그때 해당 행을 지우세요
  (`privacy.md` 1-1 표, 4장 위탁 표의 **로그인** 부분만 — 카카오 **장소 검색**은
  로그인과 무관하게 계속 쓰이므로 위탁 항목 자체는 남아야 합니다).

> **회원 탈퇴는 해결됐습니다** (2026-08-18). 「마이」 탭에 기능이 붙었고
> (`20260818071220_delete_account.sql` · `authStore.deleteAccount`),
> `privacy.md` 5장과 `terms.md` 제12조를 실제 동작에 맞춰 고쳤습니다.
>
> **발행이 끝났습니다.** 남은 것은 스토어 제출 단계에서 App Store Connect 의
> Privacy Policy URL(General → App Privacy)에 위 주소를 등록하는 것입니다.

## 문서와 코드가 어긋나면 안 되는 지점

문서에 적힌 내용은 아래 코드에서 확인한 것입니다. 코드를 고치면 문서도 같이 고쳐야 합니다.

| 문서 내용 | 근거 |
| --- | --- |
| 수집 항목 전체 | `supabase/migrations/20260811054505_schema.sql` 의 테이블 컬럼 |
| 카카오는 닉네임 · 이메일 · 프로필 사진(선택)만 | 카카오 콘솔의 **동의항목** 설정. 닉네임과 이메일이 필수, 사진이 선택입니다. **콘솔에서 동의항목을 바꾸면 `privacy.md` 1-1 표를 반드시 같이 고칠 것** |
| 모임 멤버만 조회 가능 | `supabase/migrations/20260811054614_rls.sql` |
| 알림은 4종 + 동점 안내 | `notification_queue.kind` 체크 제약. **종류를 늘리면 `terms.md` 제11조를 반드시 같이 고칠 것** — 이용자에게 약속한 목록입니다 |
| 확정 규칙 3갈래 | `supabase/migrations/20260811054759_resolution.sql` |
| 위치 · 광고 식별자 미수집 | `package.json` 에 `expo-location` 없음. 분석 · 광고 SDK 도 없습니다 — `@sentry/react-native` 는 있지만 **오류 추적**이고, `Sentry.init` 이 `sendDefaultPii: false` 로 식별자 · IP 를 보내지 않습니다 (`app/_layout.tsx`) |
| 오류 기록에 이용자 식별자가 안 붙음 (`privacy.md` 1-4 · 4장) | `Sentry.init` 의 `sendDefaultPii: false` 와 **`Sentry.setUser` 를 부르는 곳이 없다는 것**. `setUser` 를 한 곳이라도 넣으면 1-4 의 「누구에게 일어난 일인지 알 수 없습니다」가 거짓말이 되고, App Privacy 라벨도 「신원과 연결됨」으로 바뀝니다 |
| 화면 기록의 글자 · 이미지가 가려짐 (`privacy.md` 1-4) | `mobileReplayIntegration({ maskAllText: true, maskAllImages: true })`. **둘 중 하나라도 끄면 남의 닉네임 · 모임 이름이 찍힙니다** |
| 오류 기록 30일 보관 (`privacy.md` 1-4 · 4장 · 5장) | Sentry 무료 플랜의 보존 기간. **유료로 올려 기간이 늘면 세 곳을 같이 고칠 것** |
| 오류 기록에 `hint` · UUID 미포함 (`privacy.md` 4장) | `src/lib/report.ts` 가 거르는 항목과 `beforeSend` 의 마스킹. 근거는 `babel.config.js:12-23` 주석 — 기기에 남기길 거부한 값을 제3자에게 보내면 앞뒤가 안 맞습니다 |
| 사진첩 · 카메라는 프로필 사진과 모임 대표 사진에만 | `app.json` 의 `expo-image-picker` 플러그인 문구 · `src/hooks/usePickImage.ts` (권한을 쓰는 유일한 곳). **용도를 하나 더 늘리면 `privacy.md` 2장을 반드시 같이 고칠 것** |
| 탈퇴 시 삭제/유지 목록 | `supabase/migrations/20260818071220_delete_account.sql` |
| 모임 개수 상한 3개 · 인원 상한 10명 (`terms.md` 제6조 4·5항) | `private.group_create_limit()` · `enforce_group_member_limit` (`20260901065303_group_member_limit.sql`). **한 번 어긋난 적이 있습니다** — 5→3 으로 바꾸면서 약관을 못 고쳐 2026-09-02 까지 「현재 5개」로 남아 있었습니다 |
| 신고 사유 7종 (`terms.md` 제8조의2 1항 · `privacy.md` 1-2) | `reports.reason` 의 CHECK 제약 (`20260902060000_moderation.sql`) |
| 차단은 단방향 · 표시에만 영향 (`terms.md` 제9조의2 · `privacy.md` 3장) | `blocked_users` 에 `blocked_id = auth.uid()` 로 읽는 정책을 두지 않은 것, 그리고 투표·확정 경로가 차단을 참조하지 않는 것 |
| 신고 사본이 대상 삭제 후에도 남음 (`privacy.md` 5장) | `reports` 의 대상 외래키가 전부 `on delete set null` + `snapshot jsonb`. **`cascade` 로 바꾸면 문서가 거짓말이 됩니다** |
| 금칙어 자동 차단 (`terms.md` 제8조의2 3항) | `private.banned_words` + `public.reject_banned_words()` 트리거 (`20260902060300_banned_words.sql`) |
| **약관 버전** (`terms.md` 상단 · 개정 이력) | `src/lib/legal.ts` 의 `TERMS_VERSION`. 앱이 이 값을 `profiles.terms_version` 에 기록하므로 **둘이 어긋나면 존재하지 않는 버전에 동의를 받게 됩니다** |

**마지막 항목이 가장 깨지기 쉽습니다.** 문서가 "모임 · 정하기 · 후보 · 모임 일정은
남고 만든 사람만 「알 수 없음」이 된다" 고 약속하는 근거는 네 외래키가 전부
`on delete set null` 이라는 것뿐입니다 — `groups.created_by` ·
`decision_plans.created_by` · `options.created_by` · `events.owner_id`.
(원래는 넷 다 `on delete cascade` 여서 탈퇴하면 모임이 통째로 사라졌습니다.)
**하나라도 `cascade` 로 되돌리면 문서가 거짓말이 됩니다.**

방장 자동 이양과 "혼자인 모임은 함께 삭제" 는 `public.delete_account()` 안에 있습니다.
