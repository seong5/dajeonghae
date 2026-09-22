# App Store 심사 답변 원고

> **2026-09-02 「지침 2.1 Information Needed」 반려에 대한 답장**입니다.
> 원고를 저장소에 두어 git 이 이력을 갖게 합니다. 다음 라운드에서 애플이 「저번에
> 뭐라고 했죠」 할 때 근거가 됩니다.
>
> 이 문서의 순서: **어디에 보내나 → 보내기 전 확인 → 영어 본문(복붙) → Notes 필드용 축약본**

---

## 1. 어디에 보내나

**App Store Connect 의 「해결 센터(Resolution Center)」입니다.** 이메일 답장이 아닙니다 —
애플이 보낸 알림 메일에 회신하면 아무도 읽지 않습니다.

경로:

1. <https://appstoreconnect.apple.com> 로그인
2. **나의 앱(My Apps)** → **다정해**
3. 왼쪽 사이드바 **App Store** 탭 → 반려된 버전(**1.0**) 선택
4. 페이지 위쪽에 **「App 심사에서 거부됨(Rejected)」** 배너와 함께
   **「해결 센터에서 보기(View in Resolution Center)」** 링크가 있습니다. 그걸 누릅니다
   - 사이드바 맨 아래 **해결 센터** 로 바로 가도 같은 화면입니다
5. 애플 메시지 아래 **답장 입력창**에 아래 3장 본문을 붙여 넣고 **Send** 합니다
6. 첨부가 필요하면 같은 창에서 파일을 붙일 수 있습니다 (스크린샷 · 시연 영상 · PDF)

**이번에는 답장만으로 끝나지 않습니다.** 답장을 보내는 것만으로 심사가 다시 큐에
들어가는 건 맞지만, 답변이 약속하는 신고·차단 화면이 **새 빌드에만 있습니다.** 빌드를
올려 1.0 버전에 붙이고 **재제출**한 다음, 해결 센터 답장을 함께 보내세요.
답장 자체는 그래도 보내야 합니다 — 애플이 물은 질문에 대한 답이고, 같은 내용이
Notes 필드와 두 곳에 들어갑니다. 보통 24~48시간 안에 다음 답이 옵니다.

### 두 곳에 같은 내용을 넣어야 합니다

해결 센터 답장은 **이번 라운드의 심사자**만 봅니다. 다음 라운드의 다른 심사자는 못 봅니다.
그래서 애플은 같은 내용을 **App Review Information 의 Notes 필드**에도 넣으라고 합니다.

- 경로: **나의 앱 → 다정해 → App Store → 1.0 버전 → 맨 아래 「App 심사 정보」**
- **Sign-in required** 체크 → **데모 계정 2개**(아래 2장)를 사용자명/암호 칸에 적고,
  둘째 계정은 **Notes 안에** 적습니다 (칸이 한 쌍뿐입니다)
- **Notes** 칸에 4장 축약본을 붙여 넣습니다

### 언어

**영어로 씁니다.** 심사팀은 한국어 앱도 영어로 소통합니다. 앱 화면이 한국어인 것과
답변 언어는 별개입니다.

---

## 2. 보내기 전 확인

⛔ **아래가 안 끝났으면 답장을 보내지 마세요.** 답장은 심사를 다시 시작시키고,
심사자는 그 즉시 앱을 열어 봅니다. 지금 열면 신고·차단이 전부 실패합니다.

- [x] ~~`supabase db push`~~ — **끝났습니다**(2026-09-02). 마이그레이션 4개가 원격에
      올라갔고 찍어서 확인했습니다 (`docs/release-ios.md` 0장 「해결된 것」)
- [ ] **새 빌드 업로드 + 1.0 에 붙여 재제출** — 지금 TestFlight 에 있는 빌드에는 신고·차단
      코드가 없습니다(`b15001c` 이전). 아래 본문이 약속하는 화면이 그 빌드에는 없습니다
- [ ] **실기기에서 직접 눌러 확인** — 신고 · 차단 · 차단 해제 · 로그인 동의 체크박스
- [ ] **데모 계정 2개** 생성 + 같은 모임에 넣기 + **B 가 올린 후보 하나**
      (신고·차단은 남의 게시물에만 되므로 1개로는 시연이 안 됩니다)
- [ ] **Support URL** — 아직 없습니다. 필수 항목이고 본문에서도 언급합니다
      (`…notion.site/…` 공개 주소여야 합니다 — `docs/legal/README.md` 의 경고)

### 데모 계정 (본문에 넣을 값)

만든 뒤 여기에 적어 두세요. **저장소에 실제 비밀번호를 커밋하지 마세요** —
아래는 자리표시자이고, 실제 값은 App Store Connect 에만 넣습니다.

| 역할 | 이메일 | 비고 |
| --- | --- | --- |
| A — 심사자용 | `review-a@…` | 모임 방장, 마감 임박한 정하기 하나 |
| B — 신고·차단 대상역 | `review-b@…` | 같은 모임 멤버, **후보 하나 등록해 둘 것** |

---

## 3. 해결 센터 답장 본문 (영어 · 복붙용)

> ⚠️ **애플이 실제로 물은 항목과 대조하세요.** 아래는 2.1 Information Needed 에서 신규
> 개발자 계정에 흔히 오는 질문 묶음에 맞춰 쓴 것입니다. **애플 메시지에 없는 항목은 지우고,
> 있는데 여기 없는 항목은 채워 넣으세요.** 묻지 않은 것까지 길게 답하면 오히려 심사가
> 늘어집니다.

```
Hello,

Thank you for reviewing 다정해 (Dajeonghae). Please find our answers below.

1. What is the app about, and who is the target audience?

다정해 is a group decision-making app for small private groups of 2 to 10 people
— friends, couples, and families. Korean group chats often stall at "anything is
fine," and nothing gets decided. Our app moves that decision out of the chat: a
member starts a "decision," anyone in the group adds candidate places or menus,
everyone votes like/dislike, and at the deadline the app confirms the winner and
turns it into a shared calendar event.

The target audience is general users in South Korea. The app is not directed at
children, is in Korean only, and is intended for the South Korean market.

2. Do users interact with each other, and does the app include user-generated
   content?

Yes. Users create private groups and join them with an invite code. Within a
group, members can create groups, decisions, candidate entries, calendar events,
and profile nicknames and photos. All of this is user-generated content, visible
only to the members of that group. There is no public feed, no discovery, no
stranger-to-stranger messaging, and no direct messaging of any kind. Users can
only see content from groups they were invited into.

3. Content moderation (Guideline 1.2)

The app implements all of the required mechanisms:

a) Terms of use with a zero-tolerance policy for objectionable content and
   abusive users. Users must actively agree to it before they can sign in. The
   sign-in screen has a required checkbox, and all three sign-in paths (Kakao,
   Apple, and email) stay disabled until it is checked. We store the timestamp
   and the version of the terms the user agreed to.
   Terms: https://lively-sulfur-a39.notion.site/3c0a3d41f82e81839583cf569dc34e97

b) A filter for objectionable content. Our server rejects submissions containing
   profanity and hate speech at insertion time, using a database trigger applied
   to candidate names, decision titles, event titles, group names, and nicknames.

c) A mechanism for users to flag objectionable content. Every candidate entry has
   a "⋯" menu with "신고하기" (Report). The user picks a reason (sexual content,
   violence, hate speech, harassment, spam, privacy violation, or other) and can
   add a description. The reported content is hidden from the reporter
   immediately, and the report is queued for us. In addition, the group owner and
   the creator of the decision can delete an offending entry themselves, without
   waiting for us.

d) A mechanism for users to block abusive users. Group information → member "⋯"
   menu → "차단하기" (Block). Blocking hides that person's entries, nickname, and
   photo from the blocker across all groups. Blocking is one-directional and is
   never disclosed to the blocked user. Blocked users can be unblocked at any
   time from the "마이" (My) tab → "차단한 사용자" (Blocked users).

e) Published developer contact information. The "마이" (My) tab has a "문의하기"
   (Contact us) item that opens mail to greenbi0852@gmail.com. The same address
   is published in section 8 of our privacy policy.

f) We act on reported content within 24 hours. We review each report, remove
   content that violates our terms, and suspend or remove the account of the user
   who posted it.

4. Account creation and sign-in

The app requires an account because all content is private to a group. We offer
Kakao (the dominant social login in South Korea), Sign in with Apple, and email
with password. Sign in with Apple is offered alongside Kakao as required by
Guideline 4.8. Users can delete their account and all of their personal data from
inside the app: "마이" (My) tab → "회원 탈퇴" (Delete account).

We have provided two demo accounts in App Review Information. Please use both:
account A is the reviewer's account, and account B is a second member of the same
group who has posted a candidate entry, so that the report and block flows can be
exercised on someone else's content.

5. Third-party services

- Supabase — authentication, database, and push notification delivery.
- Kakao Local API — keyword search for places, so that users can pick a real
  restaurant or venue as a candidate. The request is proxied through our server;
  the API key is never included in the app. We display the "Powered by Kakao"
  attribution required by Kakao's terms. We do not send the user's location; the
  search is by keyword only, and the app does not request location permission.
- Sentry (Functional Software, Inc.) — crash and error reporting for release
  builds, so that we can diagnose failures our users run into. No user
  identifier, email, nickname, or IP address is attached to a report, and all
  text and images in session replays are masked. Reports are deleted after 30
  days. This is disclosed in our privacy policy (section 1-4 and section 4).

6. Monetization, advertising, and tracking

The app is entirely free. There are no in-app purchases, no subscriptions, and no
advertising. We use no analytics, attribution, or audience-measurement SDKs.

We do use one crash reporting SDK, Sentry, to diagnose errors in release builds.
It is configured so that no user identifier, email, nickname, or IP address is
attached to a report. We declare this in App Privacy as Crash Data, Performance
Data, and Other Diagnostic Data, all marked "Not Linked to You" and not used for
tracking.

We do not use the advertising identifier and do not present the App Tracking
Transparency prompt because we do not track users.

7. Push notifications

We send at most five kinds of notifications, all of them functional and tied to a
group the user belongs to: a new decision started, a new candidate added, a
deadline approaching, a final result, and a tie that needs the group owner to
choose. We do not send marketing or promotional push notifications.

Please let us know if you need anything further, including a demonstration video
of the reporting and blocking flows. We are happy to provide it.

Thank you,
신성오 (Seongoh Shin)
greenbi0852@gmail.com
```

---

## 4. App Review Information → Notes 필드용 축약본

Notes 칸은 길게 못 넣습니다. **심사자가 손으로 따라갈 경로**만 남깁니다.

```
Sign-in is required for all content — nothing is visible while signed out.
Please use BOTH demo accounts. Account B is in the same group as account A and
has posted a candidate entry, which account A needs in order to exercise the
report and block flows on someone else's content.

Account A (reviewer):  [email] / [password]
Account B (2nd member): [email] / [password]
Group invite code: [code]

Guideline 1.2 — where to find each mechanism:
- Zero-tolerance terms consent: launch the app; the sign-in screen has a required
  checkbox. All three sign-in buttons stay disabled until it is checked.
- Report: open the group → open the decision → any candidate card → "⋯" →
  "신고하기". The entry disappears from your view immediately.
- Block: group information → member "⋯" → "차단하기".
- Unblock: "마이" (My) tab → "차단한 사용자".
- Contact us: "마이" (My) tab → "문의하기".
- Delete account: "마이" (My) tab → "회원 탈퇴".

Note on timing: decisions are resolved by a scheduled job that runs every minute.
We left one decision with a deadline in the near future so that you can observe
the automatic confirmation and the calendar event it creates.

The app is Korean-only and intended for the South Korean market. It is free, with
no in-app purchases, no ads, and no tracking.
```

---

## 5. 안 하는 편이 나은 것

- **묻지 않은 것까지 길게 쓰지 마세요.** 3장 본문에서 애플이 안 물은 항목은 지웁니다.
- **약속을 지어내지 마세요.** 여기 적은 문장은 전부 지금 코드에 있는 동작이어야 합니다.
  화면을 고치면 이 원고와 `docs/release-ios.md` 0장 표를 **같이** 고치세요 —
  둘이 어긋나면 다음 라운드에서 심사자가 그 차이를 봅니다.
- **비밀번호를 이 파일에 커밋하지 마세요.** 실제 값은 App Store Connect 에만 넣습니다.
