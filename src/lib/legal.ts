import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';

/**
 * 약관·개인정보 처리방침 웹 문서 주소.
 *
 * 앱 안에 본문을 넣지 않는 이유는 두 가지다. 문구를 고칠 때마다 앱을 다시 배포해야 하는 게
 * 더 나쁘고, App Store 심사(5.1.1)와 스토어 메타데이터가 같은 URL 을 요구한다.
 *
 * 두 문서를 따로 두는 이유는 스토어 콘솔이 개인정보 처리방침 주소를 따로 받고,
 * 「마이」 탭 메뉴도 두 줄로 나뉘어 있기 때문이다.
 *
 * 원본은 docs/legal/*.md 이고 아래 주소는 그것을 Notion 에 게시한 것이다.
 * 문서를 고칠 때는 .md 를 먼저 고쳐 커밋하고(= git 이 개정 이력의 증적) Notion 을 갱신한다.
 * 절차는 docs/legal/README.md 를 볼 것.
 *
 * 페이지를 지우고 새로 만들면 주소 끝의 해시가 바뀌어 여기와 스토어 콘솔의 링크가
 * 동시에 죽는다. 같은 페이지를 편집할 것.
 */
export const TERMS_URL = 'https://lively-sulfur-a39.notion.site/3c0a3d41f82e81839583cf569dc34e97';
export const PRIVACY_URL = 'https://lively-sulfur-a39.notion.site/3c0a3d41f82e8134b4d6cdb06fdcef82';

/**
 * 이용자가 동의한 약관의 **시행일**. docs/legal/terms.md 머리말의 시행일과 같아야 한다.
 *
 * 약관 제3조가 「변경 시 7일 전 고지 + 계속 이용하면 동의」를 약속하는데, 어느 문서에
 * 동의했는지 남기지 않으면 그 약속을 검증할 방법이 없다. 로그인 화면의 동의 체크박스가
 * 이 값을 profiles.terms_version 에 적는다 (20260902060200_terms_consent.sql).
 *
 * 값이 x.y.z 가 아니라 날짜인 이유는 docs/legal/README.md 의 버전 규칙에 있다.
 * 요약하면 법(개인정보 보호법 제30조)이 요구하는 것이 시행 시기이고, 날짜를 쓰면
 * 이 값만으로 어느 문서인지 바로 알 수 있기 때문이다. 앱 버전과는 묶지 않는다.
 *
 * 2026-09-19 이전에는 '1.0.0' · '1.1.0' 을 적었다. 그 기록은 증적이라 고치지 않았고,
 * 무엇을 가리키는지는 README 의 매핑표에 있다.
 *
 * 약관 본문을 실질적으로 고치면 terms.md 의 시행일과 여기를 **같이** 바꿀 것.
 */
export const TERMS_VERSION = '2026-09-02';

/**
 * 문의처. App Store 지침 1.2 가 UGC 앱에 개발자 연락처 게시를 요구해서
 * 「마이」 탭에도 내놓는다. docs/legal/privacy.md 8장의 주소와 같아야 한다.
 */
export const SUPPORT_EMAIL = 'greenbi0852@gmail.com';

/** 문의 메일 앱을 연다. 메일 계정이 없는 기기도 있어 실패는 조용히 삼킨다. */
export function openSupportMail() {
  const subject = encodeURIComponent('다정해 문의');
  void Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${subject}`).catch(() => undefined);
}

/** 인앱 브라우저로 연다. 밖으로 튕겨 나가면 사용자가 돌아오지 않는다. */
export function openLegal(url: string) {
  void WebBrowser.openBrowserAsync(url).catch(() => undefined);
}
