import { makeRedirectUri } from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { create } from 'zustand';

import type { Session } from '@supabase/supabase-js';

import { env } from '@/lib/env';
import { startSessionAutoRefresh, supabase } from '@/lib/supabase';
import type { Profile } from '@/types/database';

// ============================================================
// 로그인 상태.
//
// 카카오 네이티브 SDK 대신 Supabase 의 Kakao OAuth + 웹브라우저를 씁니다.
// 네이티브 모듈이 필요 없어 Expo Go 에서도 로그인 흐름을 시험해 볼 수 있습니다.
// ============================================================

/** OAuth 콜백이 돌아올 딥링크 주소. Supabase 대시보드에도 이 값을 등록해야 합니다. */
export function getAuthRedirectUri(): string {
  return makeRedirectUri({ scheme: env.appScheme, path: 'auth-callback' });
}

type AuthStatus = 'loading' | 'signedIn' | 'signedOut';

interface AuthState {
  status: AuthStatus;
  session: Session | null;
  profile: Profile | null;
  /** 로그인이 진행 중인 동안 true (버튼 로딩 표시용) */
  signingIn: boolean;

  initialize: () => () => void;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, nickname: string) => Promise<void>;
  signInWithKakao: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateNickname: (nickname: string) => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'loading',
  session: null,
  profile: null,
  signingIn: false,

  /** 앱 시작 시 한 번 호출. 정리 함수를 돌려준다. */
  initialize: () => {
    if (!env.isConfigured) {
      set({ status: 'signedOut' });
      return () => undefined;
    }

    startSessionAutoRefresh();

    supabase.auth.getSession().then(({ data }) => {
      set({
        session: data.session,
        status: data.session ? 'signedIn' : 'signedOut',
      });
      if (data.session) void get().refreshProfile();
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      set({
        session,
        status: session ? 'signedIn' : 'signedOut',
        profile: session ? get().profile : null,
      });
      if (session) void get().refreshProfile();
    });

    return () => listener.subscription.unsubscribe();
  },

  signInWithEmail: async (email, password) => {
    requireConfigured();

    set({ signingIn: true });
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) throw new Error(describeAuthError(error.message));
    } finally {
      set({ signingIn: false });
    }
  },

  signUpWithEmail: async (email, password, nickname) => {
    requireConfigured();

    const trimmedNickname = nickname.trim();
    if (!trimmedNickname) throw new Error('이름을 입력해 주세요');
    if (trimmedNickname.length > 20) throw new Error('이름은 20자까지 쓸 수 있어요');
    if (password.length < 6) throw new Error('비밀번호는 6자 이상이어야 해요');

    set({ signingIn: true });
    try {
      // handle_new_user() 트리거가 raw_user_meta_data 의 nickname 을 읽어 프로필을 만든다.
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: { data: { nickname: trimmedNickname } },
      });

      if (error) throw new Error(describeAuthError(error.message));

      // 메일 확인이 켜져 있으면 세션 없이 사용자만 만들어진다.
      if (!data.session) {
        throw new Error(
          '가입 확인 메일을 보냈어요. 메일함을 확인하거나, ' +
            'Supabase 대시보드에서 Confirm email 을 꺼 주세요.',
        );
      }
    } finally {
      set({ signingIn: false });
    }
  },

  signInWithKakao: async () => {
    requireConfigured();

    set({ signingIn: true });
    try {
      const redirectTo = getAuthRedirectUri();

      // skipBrowserRedirect: 직접 브라우저를 띄우고 결과 URL 을 받기 위해.
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'kakao',
        options: { redirectTo, skipBrowserRedirect: true },
      });

      if (error) throw new Error(describeAuthError(error.message));
      if (!data.url) throw new Error('카카오 로그인 주소를 받지 못했어요.');

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);

      // 사용자가 그냥 닫은 경우 — 에러가 아니다.
      if (result.type !== 'success') return;

      const code = new URL(result.url).searchParams.get('code');
      if (!code) throw new Error('로그인 정보를 받지 못했어요. 다시 시도해 주세요.');

      const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
      if (exchangeError) throw new Error(describeAuthError(exchangeError.message));
    } finally {
      set({ signingIn: false });
    }
  },

  signOut: async () => {
    await supabase.auth.signOut();
    set({ session: null, profile: null, status: 'signedOut' });
  },

  refreshProfile: async () => {
    const userId = get().session?.user.id;
    if (!userId) return;

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      console.warn('프로필을 불러오지 못했어요', error.message);
      return;
    }
    set({ profile: data });
  },

  updateNickname: async (nickname) => {
    const userId = get().session?.user.id;
    if (!userId) throw new Error('로그인이 필요해요');

    const trimmed = nickname.trim();
    if (!trimmed) throw new Error('이름을 입력해 주세요');
    if (trimmed.length > 20) throw new Error('이름은 20자까지 쓸 수 있어요');

    const { data, error } = await supabase
      .from('profiles')
      .update({ nickname: trimmed })
      .eq('id', userId)
      .select()
      .single();

    if (error) throw new Error('이름을 바꾸지 못했어요');
    set({ profile: data });
  },
}));

function requireConfigured() {
  if (!env.isConfigured) {
    throw new Error('Supabase 설정이 아직 안 됐어요. .env 를 채워 주세요.');
  }
}

/** Supabase 가 주는 영어 메시지를 상황에 맞는 한국어로 바꿔 준다. */
function describeAuthError(message: string): string {
  if (/Invalid login credentials/i.test(message)) {
    return '이메일이나 비밀번호가 맞지 않아요.';
  }
  if (/User already registered|already been registered/i.test(message)) {
    return '이미 가입된 이메일이에요. 로그인해 주세요.';
  }
  if (/Email not confirmed/i.test(message)) {
    return '메일 확인이 필요한 계정이에요. Supabase 대시보드에서 Confirm email 을 꺼 주세요.';
  }
  if (/Password should be at least/i.test(message)) {
    return '비밀번호는 6자 이상이어야 해요.';
  }
  if (/valid email|invalid format/i.test(message)) {
    return '이메일 주소를 다시 확인해 주세요.';
  }
  if (/rate limit|too many requests/i.test(message)) {
    return '잠시 뒤에 다시 시도해 주세요. 요청이 너무 많았어요.';
  }
  if (/provider is not enabled|Unsupported provider/i.test(message)) {
    return '카카오 로그인 설정이 아직 안 됐어요. Supabase 대시보드에서 Kakao 프로바이더를 켜 주세요.';
  }
  if (/redirect|not allowed/i.test(message)) {
    return '로그인 주소가 등록되지 않았어요. Supabase 의 Redirect URLs 를 확인해 주세요.';
  }
  if (/signups not allowed|Signups not allowed/i.test(message)) {
    return '지금은 가입이 막혀 있어요. Supabase 의 Allow new users to sign up 을 켜 주세요.';
  }
  return '로그인에 실패했어요. 잠시 후 다시 시도해 주세요.';
}
