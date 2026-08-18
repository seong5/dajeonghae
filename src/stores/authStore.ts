import { decode } from 'base64-arraybuffer';
import { makeRedirectUri } from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { create } from 'zustand';

import type { Session } from '@supabase/supabase-js';

import { env } from '@/lib/env';
import { retryOnClockSkew, startSessionAutoRefresh, supabase } from '@/lib/supabase';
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
  /** 회원 탈퇴. 되돌릴 수 없고, 끝나면 자동으로 로그아웃된다. */
  deleteAccount: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateNickname: (nickname: string) => Promise<void>;
  /** 대표 이미지 등록. 피커가 준 base64 를 그대로 넘긴다. */
  updateAvatar: (base64: string) => Promise<void>;
  /** 대표 이미지 지우기. 이름 첫 글자 아바타로 돌아간다. */
  removeAvatar: () => Promise<void>;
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

    // 여기서는 status 만 정합니다. 프로필은 아래 리스너 한 곳에서만 읽어요 —
    // 두 곳에서 부르면 같은 프로필을 같은 순간에 여러 번 읽게 됩니다.
    // (구독을 걸면 INITIAL_SESSION 이 곧바로 오므로 초기 조회가 빠지지 않습니다.)
    supabase.auth.getSession().then(({ data }) => {
      set({
        session: data.session,
        status: data.session ? 'signedIn' : 'signedOut',
      });
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      set({
        session,
        status: session ? 'signedIn' : 'signedOut',
        profile: session ? get().profile : null,
      });

      if (!session) return;
      // 토큰만 갱신됐을 뿐 사용자는 그대로다. 이미 읽어 둔 프로필을 다시 읽지 않는다.
      if (event === 'TOKEN_REFRESHED' && get().profile) return;
      // supabase-js 는 이 콜백 안에서 다른 supabase 호출을 하지 말라고 안내한다
      // (Auth 내부 락을 잡은 채 실행되어 교착이 날 수 있다). 다음 틱으로 미룬다.
      setTimeout(() => void get().refreshProfile(), 0);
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

  deleteAccount: async () => {
    const session = get().session;
    if (!session) throw new Error('로그인이 필요해요');

    // 프로필 사진은 **RPC 보다 먼저** 지웁니다.
    // privacy.md 5장이 탈퇴 시 "프로필(닉네임 · 프로필 사진)" 을 바로 지운다고
    // 약속하는데, 계정이 사라진 뒤에는 Storage 정책(본인 파일만 지운다)에 막혀
    // 더 이상 지울 수 없습니다. 지울 수 있을 때 지웁니다.
    // 실패해도 탈퇴는 계속 진행합니다 — 사진 한 장 때문에 탈퇴를 막을 수는 없습니다.
    await removeAvatarFile(get().profile?.avatar_url).catch((caught) => {
      console.warn('탈퇴 전 프로필 사진을 지우지 못했어요', caught);
    });

    // 무엇이 지워지고 무엇이 남는지는 전부 서버가 정합니다
    // (20260818071220_delete_account.sql). 방장 자동 이양과 혼자인 모임 삭제까지
    // 한 트랜잭션이라, 앱이 순서를 흉내 내면 중간에 끊겼을 때 어긋납니다.
    const { error } = await supabase.rpc('delete_account');
    if (error) {
      console.warn('탈퇴하지 못했어요', error.code, error.message);
      throw new Error('탈퇴하지 못했어요. 잠시 후 다시 시도해 주세요.');
    }

    // ── 여기부터는 되돌릴 수 없습니다 ──
    //
    // 계정은 이미 지워졌습니다. 뒤따르는 정리가 실패해도 사용자에게 "실패했다" 고
    // 말하면 안 됩니다. 그러면 다시 누를 텐데 이번엔 계정이 없어서 진짜로 실패하고,
    // 그 사이 화면에는 사라진 계정의 세션이 남아 무엇을 조회하든 RLS 에 막힙니다.
    //
    // 계정 행이 사라져도 이미 발급된 JWT 는 만료(약 1시간) 전까지 형식상 유효해서
    // 세션은 반드시 끊어야 합니다. signOut 은 계정이 없어 생기는 401·404·403 은
    // 스스로 무시하지만(auth-js GoTrueClient `_signOut`), 네트워크 실패는 올라옵니다.
    try {
      await supabase.auth.signOut();
    } catch (caught) {
      // 저장소에 토큰이 남았더라도, 다음 갱신 시도가 실패하면 auth-js 가
      // SIGNED_OUT 을 쏘고 initialize 의 리스너가 상태를 맞춰 줍니다.
      console.warn('탈퇴 뒤 세션 정리에 실패했어요', caught);
    }

    // 성공·실패와 무관하게 상태는 내려놓습니다. status 가 signedOut 이 되면
    // app/_layout.tsx 의 Stack.Protected 가 알아서 로그인 화면으로 보냅니다.
    set({ session: null, profile: null, status: 'signedOut' });
  },

  refreshProfile: async () => {
    const userId = get().session?.user.id;
    if (!userId) return;

    const { data, error } = await retryOnClockSkew(() =>
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    );

    if (error) {
      console.warn('프로필을 불러오지 못했어요', error.code, error.message);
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

  updateAvatar: async (base64) => {
    const userId = get().session?.user.id;
    if (!userId) throw new Error('로그인이 필요해요');

    const previous = get().profile?.avatar_url ?? null;

    // 경로 첫 칸이 uid 여야 Storage 정책을 통과합니다.
    // 파일명은 추측할 수 없어야 합니다 — 공개 버킷이라 URL 을 아는 사람은
    // 그룹과 무관하게 볼 수 있고, 경로가 유일한 방어선입니다.
    const path = `${userId}/${randomFileName()}.jpg`;

    const { error: uploadError } = await supabase.storage
      .from(AVATAR_BUCKET)
      .upload(path, decode(base64), { contentType: 'image/jpeg' });

    if (uploadError) {
      console.warn('사진을 올리지 못했어요', uploadError.message);
      throw new Error('사진을 올리지 못했어요. 잠시 후 다시 시도해 주세요.');
    }

    const {
      data: { publicUrl },
    } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path);

    const { data, error } = await supabase
      .from('profiles')
      .update({ avatar_url: publicUrl })
      .eq('id', userId)
      .select()
      .single();

    if (error) {
      // 행 갱신에 실패했으면 방금 올린 파일은 아무도 가리키지 않는 쓰레기입니다.
      await removeAvatarFile(publicUrl).catch(() => undefined);
      throw new Error('사진을 저장하지 못했어요');
    }

    set({ profile: data });

    // 옛 파일은 이제 아무도 안 씁니다. 안 지우면 바꿀 때마다 쌓입니다.
    // 실패해도 사용자에게 알리지 않습니다 — 사진은 이미 바뀌었습니다.
    await removeAvatarFile(previous).catch((caught) => {
      console.warn('옛 프로필 사진을 지우지 못했어요', caught);
    });
  },

  removeAvatar: async () => {
    const userId = get().session?.user.id;
    if (!userId) throw new Error('로그인이 필요해요');

    const previous = get().profile?.avatar_url ?? null;

    const { data, error } = await supabase
      .from('profiles')
      .update({ avatar_url: null })
      .eq('id', userId)
      .select()
      .single();

    if (error) throw new Error('사진을 지우지 못했어요');
    set({ profile: data });

    await removeAvatarFile(previous).catch((caught) => {
      console.warn('프로필 사진 파일을 지우지 못했어요', caught);
    });
  },
}));

// ============================================================
// 프로필 사진 보관함
// ============================================================

const AVATAR_BUCKET = 'avatars';

/** 공개 URL 에서 이 버킷의 경로를 떼어낼 때 쓰는 표식 */
const AVATAR_URL_MARK = `/storage/v1/object/public/${AVATAR_BUCKET}/`;

function randomFileName(): string {
  // 파일명이 추측 가능하면 공개 버킷에서 남의 사진을 찾아낼 수 있습니다.
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * 우리 버킷에 있는 사진이면 지운다.
 *
 * `avatar_url` 이 항상 우리 파일인 것은 아닙니다 — 카카오로 가입하면
 * `handle_new_user()` 가 카카오 CDN 주소를 넣습니다. 그건 우리가 지울 수도 없고
 * 지워서도 안 되므로, 우리 경로 표식이 있을 때만 손댑니다.
 */
async function removeAvatarFile(url: string | null | undefined): Promise<void> {
  if (!url) return;

  const at = url.indexOf(AVATAR_URL_MARK);
  if (at < 0) return;

  const path = url.slice(at + AVATAR_URL_MARK.length).split('?')[0];
  if (!path) return;

  const { error } = await supabase.storage.from(AVATAR_BUCKET).remove([path]);
  if (error) throw new Error(error.message);
}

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
