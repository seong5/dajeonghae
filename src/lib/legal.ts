import * as WebBrowser from 'expo-web-browser';

/**
 * 약관·개인정보 처리방침 웹 문서 주소.
 *
 * 앱 안에 본문을 넣지 않는 이유는 두 가지다. 문구를 고칠 때마다 앱을 다시 배포해야 하는 게
 * 더 나쁘고, App Store 심사(5.1.1)와 스토어 메타데이터가 같은 URL 을 요구한다.
 *
 * 두 문서를 따로 두는 이유는 스토어 콘솔이 개인정보 처리방침 주소를 따로 받고,
 * 「마이」 탭 메뉴도 두 줄로 나뉘어 있기 때문이다.
 *
 * 아직 발행 전이라 둘 다 비어 있다. 비어 있으면 로그인 화면의 약관 줄과 「마이」 탭의
 * 두 메뉴가 눌리지 않는 상태로 보인다 — 주소만 채우면 그대로 살아난다.
 * 채우는 절차는 docs/legal/README.md 를 볼 것.
 */
export const TERMS_URL = '';
export const PRIVACY_URL = '';

/** 인앱 브라우저로 연다. 밖으로 튕겨 나가면 사용자가 돌아오지 않는다. */
export function openLegal(url: string) {
  void WebBrowser.openBrowserAsync(url).catch(() => undefined);
}
