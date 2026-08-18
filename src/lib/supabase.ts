import 'react-native-url-polyfill/auto';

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

// ============================================================
// 시계 어긋남 재시도
//
// PostgREST 는 토큰의 iat 를 오차 허용 없이 검사합니다. Auth 가 토큰에 발급 시각을
// 찍는 순간과 PostgREST 가 그것을 검사하는 순간의 시계가 수백 ms 어긋나면,
// 갓 발급된 토큰이 그 짧은 동안 "미래에 발급된 토큰"(PGRST303 · JWT issued at future)
// 으로 거부됩니다. 로그인·토큰 갱신 직후 첫 요청만 간헐적으로 걸립니다.
// 초 경계를 넘길 만큼만 쉬었다가 한 번 더 보내면 지나갑니다.
//
// 지금은 authStore.refreshProfile 만 씁니다. 로그인 직후 함께 나가는 다른 조회
// (groupStore.fetchGroups · notificationStore 등)에서도 같은 401 이 보이면
// 그 호출을 이 헬퍼로 감싸면 됩니다.
// ============================================================

const CLOCK_SKEW_CODE = 'PGRST303';
const CLOCK_SKEW_RETRY_MS = 1200;

/** run 은 매번 새 쿼리 빌더를 만들어 돌려줘야 한다 (빌더는 한 번만 await 할 수 있다). */
export async function retryOnClockSkew<T extends { error: { code: string } | null }>(
  run: () => PromiseLike<T>,
): Promise<T> {
  const first = await run();
  if (first.error?.code !== CLOCK_SKEW_CODE) return first;

  await new Promise((resolve) => setTimeout(resolve, CLOCK_SKEW_RETRY_MS));
  return run();
}
