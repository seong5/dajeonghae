import 'react-native-url-polyfill/auto';
// PKCE 가 s256 으로 계산되도록 crypto.subtle 을 채운다. 클라이언트를 만들기 전에.
import '@/lib/webcrypto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupportedStorage } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';

import { env } from '@/lib/env';
import type { Database } from '@/types/database';

// ============================================================
// 세션 저장소
//
// 로그인 세션에는 access token 이 들어 있어 SecureStore(키체인/키스토어)에 둡니다.
// 그런데 SecureStore 는 값 하나가 2048 바이트를 넘으면 경고를 내고 저장이 불안정해집니다.
// Supabase 세션 JSON 은 provider token 까지 붙으면 이 한도를 쉽게 넘기므로
// 값을 잘라서 나눠 저장하고, 읽을 때 다시 붙입니다.
// ============================================================

const CHUNK_SIZE = 1800;
/** 조각 개수를 적어 두는 키의 접미사 */
const COUNT_SUFFIX = '.chunks';

const secureStoreAdapter: SupportedStorage = {
  async getItem(key) {
    const rawCount = await SecureStore.getItemAsync(`${key}${COUNT_SUFFIX}`);

    // 나눠 저장한 적이 없는 값(작은 값)은 그대로 들어 있다.
    if (rawCount === null) {
      return SecureStore.getItemAsync(key);
    }

    const count = Number(rawCount);
    if (!Number.isInteger(count) || count < 1) return null;

    const parts: string[] = [];
    for (let i = 0; i < count; i += 1) {
      const part = await SecureStore.getItemAsync(`${key}.${i}`);
      // 한 조각이라도 없으면 이어붙일 수 없다. 손상된 세션으로 보고 버린다.
      if (part === null) return null;
      parts.push(part);
    }
    return parts.join('');
  },

  async setItem(key, value) {
    // 이전에 남아 있던 조각을 먼저 지운다 (새 값이 더 짧을 수 있다).
    await clearChunks(key);

    if (value.length <= CHUNK_SIZE) {
      await SecureStore.setItemAsync(key, value);
      return;
    }

    // 예전에 통짜로 저장돼 있던 값이 남아 getItem 을 헷갈리게 하지 않도록 지운다.
    await SecureStore.deleteItemAsync(key);

    const count = Math.ceil(value.length / CHUNK_SIZE);
    for (let i = 0; i < count; i += 1) {
      await SecureStore.setItemAsync(
        `${key}.${i}`,
        value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
      );
    }
    // 조각을 다 쓴 뒤에 개수를 적는다. 중간에 죽으면 "없는 값" 이 되어 안전하다.
    await SecureStore.setItemAsync(`${key}${COUNT_SUFFIX}`, String(count));
  },

  async removeItem(key) {
    await clearChunks(key);
    await SecureStore.deleteItemAsync(key);
  },
};

async function clearChunks(key: string) {
  const rawCount = await SecureStore.getItemAsync(`${key}${COUNT_SUFFIX}`);
  if (rawCount === null) return;

  const count = Number(rawCount);
  await SecureStore.deleteItemAsync(`${key}${COUNT_SUFFIX}`);

  if (!Number.isInteger(count)) return;
  for (let i = 0; i < count; i += 1) {
    await SecureStore.deleteItemAsync(`${key}.${i}`);
  }
}

// 웹에는 SecureStore 가 없다.
const storage: SupportedStorage = Platform.OS === 'web' ? AsyncStorage : secureStoreAdapter;

// ============================================================
// 시계 어긋남 재시도 (PGRST303)
//
// PostgREST 는 토큰의 iat 를 오차 허용 없이 검사합니다. Auth 가 발급 시각을 찍는 순간과
// PostgREST 워커가 그것을 검사하는 순간의 시계가 수백 ms 어긋나면, 갓 발급된 토큰이 그
// 짧은 동안 "미래에 발급된 토큰"(PGRST303) 으로 401 을 받습니다.
//
// 왜 호출 지점마다 감싸지 않고 fetch 한 곳에서 잡는가:
//   원격 edge_logs 에서 실제 사고를 확인했습니다. 토큰 갱신(08:27:52) 직후 같은 토큰으로
//   나간 5개 요청 중 profiles·notification_queue 등 4개는 200 이었고 group_members 하나만
//   401 이었습니다. 워커마다 시계가 미세하게 달라 어느 요청이 걸릴지는 매번 다릅니다.
//   스토어의 조회 지점은 35곳이 넘으므로 지점별 래핑은 반드시 빠뜨리게 됩니다.
//   또 이 사고의 방아쇠는 로그인이 아니라 TOKEN_REFRESHED 였습니다 — 앱을 켜 둔 채
//   한 시간이 지나면 언제든 재발합니다. 토큰 수명을 늘려도 갱신마다 확률은 같습니다
//   (횟수만 줄 뿐이고, 탈퇴한 계정의 토큰이 살아 있는 시간만 길어집니다).
//
// 재시도는 정확히 1회. 기기 시계는 무관합니다 — 발급도 검사도 서버 쪽이라 어긋남은
// NTP 오차 범위입니다. 그래도 실패하면 스토어가 한국어 문구로 던지고, 화면이
// 「다시 시도」를 내놓습니다.
// ============================================================

const CLOCK_SKEW_CODE = 'PGRST303';
const CLOCK_SKEW_RETRY_MS = 1200;

// 타입은 반드시 선언 쪽에 답니다. supabase-js 의 옵션 타입이 `type Fetch = typeof fetch`
// 라서 이렇게 써야 정확히 맞고, input/init 은 문맥 추론으로 채워집니다.
const fetchRetryingClockSkew: typeof fetch = async (input, init) => {
  const first = await fetch(input, init);

  // 시계 어긋남은 PostgREST 의 401 로만 온다. 그 밖의 응답은 본문조차 건드리지 않는다.
  if (first.status !== 401) return first;
  // URL 모양에 기대는 검사다. supabase-js 가 new URL('rest/v1', baseUrl) 로 만든다.
  // 이 가드가 GoTrue(로그인 실패 401)·Storage 를 먼저 걸러 준다.
  if (typeof input !== 'string' || !input.includes('/rest/v1/')) return first;
  // Request 객체나 문자열 아닌 body 는 두 번째로 못 보낼 수 있어 손대지 않는다.
  // (PostgREST 로 나가는 본문은 언제나 JSON 문자열이라 실제로 걸릴 일은 없다.)
  if (init?.body != null && typeof init.body !== 'string') return first;

  // clone() 은 본문을 소비하지 않는다 — RN 의 whatwg-fetch 는 내부 _bodyInit 을 다시
  // 감쌀 뿐이다. 여기가 이 응답을 처음 만지는 곳이라 원본은 그대로 호출자에게 넘어간다.
  const body = await first
    .clone()
    .text()
    .catch(() => '');
  if (!body.includes(CLOCK_SKEW_CODE)) return first;

  // 쿼리스트링을 떼고 경로만 남긴다. PostgREST 의 필터는 `?id=eq.<uuid>` 처럼
  // 사용자·그룹 식별자를 그대로 달고 있는데, 개발 중 콘솔과 기기 로그에 남길 이유가
  // 없다. 어느 테이블이었는지만 알면 충분하다.
  // (릴리스에서는 transform-remove-console 이 이 줄을 통째로 지운다.)
  console.warn(
    `시계 어긋남(${CLOCK_SKEW_CODE}) — ${CLOCK_SKEW_RETRY_MS}ms 뒤 한 번만 다시 보내요`,
    String(typeof input === 'string' ? input : (input as Request).url ?? input).split('?')[0],
  );
  await new Promise((resolve) => setTimeout(resolve, CLOCK_SKEW_RETRY_MS));

  // Authorization 은 supabase-js 가 우리보다 먼저 넣어 둔 값 그대로다. 같은 토큰을 다시
  // 보내야 한다 — 서버 시계가 그 토큰의 iat 를 지나가길 기다리는 것이므로.
  return fetch(input, init);
};

// env 가 비어 있어도 import 단계에서 죽지 않게 자리표시자를 넣는다.
// 이 값으로 실제 요청이 나가는 일은 없다 — 앱이 "설정이 필요해요" 화면에서 멈추기 때문.
export const supabase = createClient<Database>(
  env.supabaseUrl ?? 'https://placeholder.supabase.co',
  env.supabaseAnonKey ?? 'placeholder-anon-key',
  {
    auth: {
      storage,
      autoRefreshToken: true,
      persistSession: true,
      // 딥링크로 돌아온 URL 은 authStore 가 직접 처리한다.
      detectSessionInUrl: false,
      // 네이티브에서는 PKCE 가 권장 흐름이다.
      flowType: 'pkce',
    },
    global: { fetch: fetchRetryingClockSkew },
  },
);

// 앱이 백그라운드에 있는 동안 토큰을 갱신할 필요는 없다.
// 포그라운드로 돌아올 때만 갱신 타이머를 돌린다.
let appStateSubscription: { remove: () => void } | null = null;

export function startSessionAutoRefresh() {
  if (appStateSubscription || Platform.OS === 'web') return;

  if (AppState.currentState === 'active') {
    supabase.auth.startAutoRefresh();
  }

  appStateSubscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}

export function stopSessionAutoRefresh() {
  appStateSubscription?.remove();
  appStateSubscription = null;
  supabase.auth.stopAutoRefresh();
}
