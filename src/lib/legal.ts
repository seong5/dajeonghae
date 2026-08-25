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
 * 원본은 docs/legal/*.md 이고 아래 주소는 그것을 Notion 에 게시한 것이다.
 * 문서를 고칠 때는 .md 를 먼저 고쳐 커밋하고(= git 이 개정 이력의 증적) Notion 을 갱신한다.
 * 절차는 docs/legal/README.md 를 볼 것.
 *
 * 페이지를 지우고 새로 만들면 주소 끝의 해시가 바뀌어 여기와 스토어 콘솔의 링크가
 * 동시에 죽는다. 같은 페이지를 편집할 것.
 */
export const TERMS_URL = 'https://lively-sulfur-a39.notion.site/3c0a3d41f82e81839583cf569dc34e97';
export const PRIVACY_URL = 'https://lively-sulfur-a39.notion.site/3c0a3d41f82e8134b4d6cdb06fdcef82';

/** 인앱 브라우저로 연다. 밖으로 튕겨 나가면 사용자가 돌아오지 않는다. */
export function openLegal(url: string) {
  void WebBrowser.openBrowserAsync(url).catch(() => undefined);
}
