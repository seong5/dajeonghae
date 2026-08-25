import { encode as base64Encode } from 'base64-arraybuffer';
import * as Crypto from 'expo-crypto';

// ============================================================
// WebCrypto 폴리필 — PKCE 가 조용히 약해지는 것을 막는다.
//
// supabase.ts 는 `flowType: 'pkce'` 로 설정돼 있다. 그런데 Hermes 에는 WebCrypto 가
// 없어서, 그대로 두면 code challenge 가 s256 이 아니라 **plain** 으로 떨어진다.
// plain 이면 challenge 가 verifier 와 똑같은 문자열이라, 인가 코드를 가로챈 쪽이
// verifier 를 그대로 알게 된다 — PKCE 를 켠 의미가 사라진다.
//
// 근거는 @supabase/auth-js/dist/module/lib/helpers.js 의 generatePKCEChallenge:
//
//   const hasCryptoSupport = typeof crypto !== 'undefined' &&
//       typeof crypto.subtle !== 'undefined' &&
//       typeof TextEncoder !== 'undefined';
//   if (!hasCryptoSupport) {
//       console.warn('WebCrypto API is not supported. Code challenge method will
//                     default to use plain instead of sha256.');
//       return verifier;                      // ← challenge = verifier
//   }
//   const hashed = await sha256(verifier);
//   return btoa(hashed)…                      // ← btoa 도 쓴다
//
// 셋 중 실제로 없는 것은 `crypto` 하나다.
//   - TextEncoder — Hermes 내장. Expo 도 TextDecoder 만 설치하고 TextEncoder 는
//     그냥 쓴다 (expo/src/winter/runtime.native.ts, TextDecoderStream.ts).
//   - btoa — Hermes 0.12+ 내장 (이 프로젝트는 v0.17.0).
//   - crypto — 없다. expo-crypto 는 네이티브에 전역을 설치하지 않는다.
//     웹 구현(ExpoCrypto.web.ts)만 이미 있는 전역을 *읽을* 뿐이다.
//
// btoa 도 없을 때만 채운다. 폴리필을 넣으면 hasCryptoSupport 가 true 가 되어
// auth-js 가 btoa 까지 진행하므로, 혹시 없으면 지금의 **경고가 로그인 크래시로**
// 바뀐다. 세 줄로 그 위험을 없앤다.
//
// getRandomValues 도 같이 채운다. 같은 파일의 generatePKCEVerifier 가 crypto 가
// 없으면 Math.random() 으로 verifier 를 만든다 — 지금이 그 상태다.
//
// 이 모듈은 react-native-url-polyfill/auto 처럼 **부르기만 하면 설치**된다.
// supabase.ts 맨 위에서 부른다. PKCE 를 계산하는 것이 supabase.auth 라서,
// 그 클라이언트를 만드는 파일보다 먼저 실행되는 경로가 있을 수 없다.
// ============================================================

// globalThis.crypto 는 readonly Crypto 로 선언돼 있어 그대로는 채울 수 없다.
// 쓰기 가능한 모양으로 한 번만 좁혀서 쓴다.
type WritableCrypto = {
  getRandomValues?: unknown;
  randomUUID?: unknown;
  subtle?: unknown;
};

const target = globalThis as unknown as {
  crypto?: WritableCrypto;
  btoa?: (data: string) => string;
};

if (!target.crypto) {
  // 통째로 없으면 빈 객체부터 만든다. 아래에서 필요한 것만 채운다.
  target.crypto = {};
}

const cryptoRef = target.crypto;

if (typeof cryptoRef.getRandomValues !== 'function') {
  // expo-crypto 쪽이 넘긴 배열을 그대로 채워 돌려준다 — WebCrypto 규격과 같다.
  cryptoRef.getRandomValues = (array: ArrayBufferView | null) => {
    if (array === null) throw new TypeError('getRandomValues 에 배열이 필요해요');
    return Crypto.getRandomValues(array as Uint8Array);
  };
}

if (typeof cryptoRef.randomUUID !== 'function') {
  cryptoRef.randomUUID = () => Crypto.randomUUID();
}

if (!cryptoRef.subtle) {
  // 필요한 것은 digest 하나뿐이라 SubtleCrypto 전체를 흉내 내지 않는다.
  // 나머지 메서드를 부르면 `undefined is not a function` 으로 바로 드러나는 편이,
  // 조용히 잘못된 값을 돌려주는 것보다 낫다.
  cryptoRef.subtle = {
    digest(algorithm: string | { name: string }, data: BufferSource) {
      // WebCrypto 는 'SHA-256' 문자열과 { name: 'SHA-256' } 객체를 둘 다 받는다.
      // auth-js 는 문자열로 부르지만 규격에 맞춰 양쪽을 정규화한다.
      const name = typeof algorithm === 'string' ? algorithm : algorithm.name;
      return Crypto.digest(name as Crypto.CryptoDigestAlgorithm, data);
    },
  };
}

if (typeof target.btoa !== 'function') {
  // 인자는 바이너리 문자열이다 (문자당 한 바이트). 코드포인트를 그대로 바이트로 옮긴다.
  target.btoa = (data: string) => {
    const bytes = new Uint8Array(data.length);
    for (let i = 0; i < data.length; i += 1) {
      const code = data.charCodeAt(i);
      if (code > 0xff) {
        throw new Error('btoa 는 바이너리 문자열만 받아요 (문자당 1바이트)');
      }
      bytes[i] = code;
    }
    return base64Encode(bytes.buffer);
  };
}
