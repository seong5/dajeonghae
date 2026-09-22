import * as AppleAuthentication from 'expo-apple-authentication';
import { makeRedirectUri } from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { create } from 'zustand';

import type { Session } from '@supabase/supabase-js';

import { unregisterPushToken } from '@/hooks/usePushRegistration';
import { env } from '@/lib/env';
import { AVATAR_BUCKET, removeUploadedImage, uploadPublicImage } from '@/lib/imageUpload';
import { TERMS_VERSION } from '@/lib/legal';
import { reportError, reportNote } from '@/lib/report';
import { startSessionAutoRefresh, supabase } from '@/lib/supabase';
import type { Profile } from '@/types/database';

// ============================================================
// 로그인 상태.
//
// 카카오 네이티브 SDK 대신 Supabase 의 Kakao OAuth + 웹브라우저를 씁니다.
// 네이티브 모듈이 필요 없어 Expo Go 에서도 로그인 흐름을 시험해 볼 수 있습니다.
// ============================================================

/**
 * handle_new_user() 가 이름을 못 찾았을 때 넣는 값. 그 마이그레이션과 짝이라
 * 한쪽만 고치면 애플 이름 채우기가 조용히 멈춘다.
 */
const NICKNAME_FALLBACK = '친구';

/**
 * 로그인 화면에서 무관용 정책에 동의한 사실.
 *
 * 동의는 로그인 **전**에 받는데 profiles 행은 로그인 **후**에 생긴다. 스토어 상태로
 * 두면 로그인 직후의 리렌더에 휩쓸리므로 모듈 지역 변수에 담아 두었다가,
 * 프로필을 읽은 뒤 비어 있으면 채운다 (App Store 지침 1.2 의 첫 요건).
 *
 * 기록에 실패해도 로그인은 성공으로 둔다 — 다음 실행에서 다시 시도한다.
 */
let pendingConsent = false;

/** 로그인 화면이 「동의하고 시작」을 눌렀을 때 부른다. */
export function markTermsAgreed() {
  pendingConsent = true;
}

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
  /** iOS 전용. App Store 4.8 이 카카오와 함께 제공하도록 요구한다. */
  signInWithApple: () => Promise<void>;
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
      // 타이머 콜백이라 여기서 던지면 어떤 화면도 잡지 못한다.
      setTimeout(() => {
        get()
          .refreshProfile()
          .catch((caught) => reportError('프로필을 새로 불러오지 못했어요', caught));
      }, 0);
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
        reportError('세션 없이 사용자만 생겼어요 — Authentication → Confirm email 이 켜져 있습니다.');
        throw new Error('가입 확인 메일을 보냈어요. 메일함을 확인해 주세요.');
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

      // preferEphemeralSession 은 SSO 를 끄려는 게 아니라 **iOS 시스템 경고를 없애려는 것**이다.
      //
      // 끄면 ASWebAuthenticationSession 이 카카오 페이지에 닿기 전에 이런 창을 하나 끼워 넣는다:
      //   「"app"이(가) "fwpracsbeavqglzqlzvw.supabase.co"을(를) 사용하여 로그인하려고 합니다」
      // 여기 뜨는 것은 등록 가능 도메인(eTLD+1)인데, Public Suffix List 에 `supabase.co` 가
      // 공용 접미사로 올라가 있어서(Supabase 가 직접 제출 — 프로젝트 간 쿠키 격리 목적)
      // eTLD+1 이 **프로젝트 ref 를 포함한 전체 문자열**이 된다. 즉 로그인 첫 화면에
      // 프로젝트 주소가 통째로 박힌다. 키가 새는 것은 아니지만(anon key 는 원래 공개값이고
      // RLS 로 막는다) 첫 인상이 나쁘다.
      //
      // PSL 스냅샷이 OS 버전마다 달라 시뮬레이터(26.0)에서는 `supabase.co` 로 짧게 보이고
      // 실기기(26.6)에서는 전체가 보인다. **짧게 보이는 쪽이 사라질 동작이다** —
      // 기기가 업데이트될수록 전원이 전체 주소를 보게 된다.
      //
      // true 로 두면 사파리와 쿠키를 공유하지 않으므로 iOS 가 물어볼 이유가 없어져 창이 안 뜬다.
      // 대가는 사파리 세션 재사용 포기다. 이 앱에서는 손실이 거의 없다 — 카카오 로그인 페이지가
      // 카카오톡 앱으로 넘겨 주고, 세션은 SecureStore 에 남아(lib/supabase.ts) 재로그인이 드물다.
      //
      // 「사파리에 로그인돼 있는데 또 물어보네」로 되돌리지 말 것. 그게 이 옵션의 대가다.
      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo, {
        preferEphemeralSession: true,
      });

      // 사용자가 그냥 닫은 경우 — 에러가 아니다.
      if (result.type !== 'success') return;

      const params = new URL(result.url).searchParams;

      // 카카오 동의 화면에서 「취소」를 누르면 code 대신 error=access_denied 가 옵니다.
      // 이것도 사용자의 선택이지 실패가 아니라, 브라우저를 닫은 위 경우와 똑같이 조용히
      // 돌아갑니다. 아래 문구로 떨어뜨리면 방금 그만두기로 한 사람에게 다시 시도를 권하게 됩니다.
      if (params.get('error') === 'access_denied') return;

      const code = params.get('code');
      if (!code) throw new Error('로그인 정보를 받지 못했어요. 다시 시도해 주세요.');

      const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
      if (exchangeError) throw new Error(describeAuthError(exchangeError.message));
    } finally {
      set({ signingIn: false });
    }
  },

  signInWithApple: async () => {
    requireConfigured();

    set({ signingIn: true });
    try {
      // nonce 를 넘기지 않는다.
      //
      // 처음에는 Firebase 관행대로 해시를 애플에 · 원본을 Supabase 에 줬는데,
      // 애플이 Face ID 까지 통과시킨 뒤 서버에서 거절하면서 ERR_REQUEST_CANCELED 를
      // 돌려줬다(「가입을 완료할 수 없습니다」). Supabase 공식 React Native 예제도
      // nonce 를 넘기지 않는다 — gotrue 의 대조 방식이 Firebase 와 달라서다.
      //
      // 한쪽만 빼면 "둘 다 있거나 둘 다 없어야 한다" 로 막히므로 양쪽에서 함께 뺀다.
      // 네이티브 시트라 토큰이 앱 밖으로 나가지 않는다는 점이 이 선택의 근거다.
      let credential: AppleAuthentication.AppleAuthenticationCredential;
      try {
        credential = await AppleAuthentication.signInAsync({
          requestedScopes: [
            AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
            AppleAuthentication.AppleAuthenticationScope.EMAIL,
          ],
        });
      } catch (caught) {
        const failure = caught as { code?: string; message?: string };

        // 애플이 준 ASAuthorizationError 코드를 남긴다. 이게 없으면 「가입을 완료할 수
        // 없습니다」가 떴을 때 원인을 찍어서 맞히는 수밖에 없다.
        reportError('[apple] signInAsync 실패', failure);

        // 시트에서 「취소」를 누른 것은 실패가 아니다. 카카오의 access_denied 와
        // 똑같이 조용히 돌아간다 — 방금 그만두기로 한 사람에게 재시도를 권하지 않는다.
        if (failure.code === 'ERR_REQUEST_CANCELED') return;

        throw new Error('Apple 로그인을 마치지 못했어요. 잠시 후 다시 시도해 주세요.');
      }

      if (!credential.identityToken) {
        throw new Error('로그인 정보를 받지 못했어요. 다시 시도해 주세요.');
      }

      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'apple',
        token: credential.identityToken,
      });

      if (error) {
        // describeAuthError 가 모르는 문구를 전부 뭉개므로 원문을 따로 남긴다.
        reportError('[apple] signInWithIdToken 실패', error);
        throw new Error(describeAuthError(error.message, 'Apple'));
      }

      // 애플이 이름을 준 것은 이번이 처음이자 마지막일 수 있다. 바로 심는다.
      const named = await adoptAppleName(data.user?.id, credential.fullName);
      if (named) set({ profile: named });
    } finally {
      set({ signingIn: false });
    }
  },

  signOut: async () => {
    // signOut 보다 **앞**이어야 한다 (이유는 unregisterPushToken 쪽에).
    // 실패해도 로그아웃은 계속한다 — 토큰 한 줄 때문에 막을 일이 아니다.
    await unregisterPushToken().catch((caught) => {
      reportNote('로그아웃 전 푸시 토큰을 지우지 못했어요', caught);
    });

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
    await removeUploadedImage(AVATAR_BUCKET, get().profile?.avatar_url).catch((caught) => {
      reportNote('탈퇴 전 프로필 사진을 지우지 못했어요', caught);
    });

    // 무엇이 지워지고 무엇이 남는지는 전부 서버가 정합니다
    // (20260818071220_delete_account.sql). 방장 자동 이양과 혼자인 모임 삭제까지
    // 한 트랜잭션이라, 앱이 순서를 흉내 내면 중간에 끊겼을 때 어긋납니다.
    const { error } = await supabase.rpc('delete_account');
    if (error) {
      reportError('탈퇴하지 못했어요', error);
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
      reportNote('탈퇴 뒤 세션 정리에 실패했어요', caught);
    }

    // 성공·실패와 무관하게 상태는 내려놓습니다. status 가 signedOut 이 되면
    // app/_layout.tsx 의 Stack.Protected 가 알아서 로그인 화면으로 보냅니다.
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
      reportError('프로필을 불러오지 못했어요', error);
      return;
    }
    set({ profile: data });

    // 아직 동의 기록이 없고 이번에 동의하고 들어왔다면 남긴다.
    // 곁가지라 기다리지 않는다 — 실패해도 로그인은 이미 끝났다.
    if (data && !data.terms_agreed_at && pendingConsent) {
      void recordTermsConsent(userId);
    }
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

    // P0002 는 금칙어 트리거다 (20260902060300_banned_words.sql).
    // DB 가 한국어로 말해 주므로 그대로 올린다 — "이름을 바꾸지 못했어요" 로
    // 뭉개면 사용자는 무엇을 고쳐야 할지 알 수 없다.
    if (error?.code === 'P0002') throw new Error(error.message);
    if (error) throw new Error('이름을 바꾸지 못했어요');
    set({ profile: data });
  },

  updateAvatar: async (base64) => {
    const userId = get().session?.user.id;
    if (!userId) throw new Error('로그인이 필요해요');

    const previous = get().profile?.avatar_url ?? null;

    // 경로 첫 칸이 uid 여야 Storage 정책을 통과합니다.
    const publicUrl = await uploadPublicImage(AVATAR_BUCKET, userId, base64);

    const { data, error } = await supabase
      .from('profiles')
      .update({ avatar_url: publicUrl })
      .eq('id', userId)
      .select()
      .single();

    if (error) {
      // 행 갱신에 실패했으면 방금 올린 파일은 아무도 가리키지 않는 쓰레기입니다.
      await removeUploadedImage(AVATAR_BUCKET, publicUrl).catch(() => undefined);
      throw new Error('사진을 저장하지 못했어요');
    }

    set({ profile: data });

    // 옛 파일은 이제 아무도 안 씁니다. 안 지우면 바꿀 때마다 쌓입니다.
    // 실패해도 사용자에게 알리지 않습니다 — 사진은 이미 바뀌었습니다.
    await removeUploadedImage(AVATAR_BUCKET, previous).catch((caught) => {
      reportNote('옛 프로필 사진을 지우지 못했어요', caught);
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

    await removeUploadedImage(AVATAR_BUCKET, previous).catch((caught) => {
      reportNote('프로필 사진 파일을 지우지 못했어요', caught);
    });
  },
}));

/**
 * 무관용 정책 동의 시각을 프로필에 남긴다.
 *
 * 한 번 남기면 pendingConsent 를 내려 다시 쓰지 않는다 — 재로그인할 때마다
 * 시각이 갱신되면 "언제 처음 동의했는가" 를 잃는다.
 */
async function recordTermsConsent(userId: string) {
  const { error } = await supabase
    .from('profiles')
    .update({ terms_agreed_at: new Date().toISOString(), terms_version: TERMS_VERSION })
    .eq('id', userId);

  if (error) {
    // 다음 실행에서 다시 시도한다. 로그인을 막을 일은 아니다.
    reportError('약관 동의 기록을 남기지 못했어요', error);
    return;
  }
  pendingConsent = false;
}

function requireConfigured() {
  if (!env.isConfigured) {
    throw new Error('Supabase 설정이 아직 안 됐어요. .env 를 채워 주세요.');
  }
}

/**
 * 애플이 준 이름을 프로필에 심는다.
 *
 * **애플은 이름을 최초 승인 때 딱 한 번만 준다.** ID 토큰에는 이름 클레임이 아예
 * 없어서 handle_new_user() 의 폴백(name → nickname → full_name → preferred_username)
 * 이 전부 빗나가고, 그대로 두면 애플로 가입한 사람은 전원 「친구」가 된다.
 *
 * 닉네임이 아직 그 폴백일 때만 덮어쓴다. 사용자가 「마이」에서 직접 바꾼 이름을
 * 재승인 때 되돌리지 않기 위해서다.
 *
 * 실패해도 로그인은 성공이다 — 이름은 「마이」에서 바꿀 수 있다.
 */
async function adoptAppleName(
  userId: string | undefined,
  fullName: AppleAuthentication.AppleAuthenticationFullName | null,
): Promise<Profile | null> {
  if (!userId) return null;

  const given = fullName?.givenName?.trim() ?? '';
  const family = fullName?.familyName?.trim() ?? '';
  // 두 번째 로그인부터는 언제나 여기서 끝난다.
  if (!given && !family) return null;

  // 한글 이름은 성+이름을 붙이고(홍길동), 그 밖에는 띄운다(John Smith).
  const name = (/[가-힣]/.test(given + family) ? `${family}${given}` : `${given} ${family}`).trim();
  if (!name) return null;

  const { data: current } = await supabase
    .from('profiles')
    .select('nickname')
    .eq('id', userId)
    .maybeSingle();

  if (!current || current.nickname !== NICKNAME_FALLBACK) return null;

  const { data, error } = await supabase
    .from('profiles')
    .update({ nickname: name.slice(0, 20) })
    .eq('id', userId)
    .select()
    .single();

  if (error) {
    reportError('Apple 이름을 프로필에 넣지 못했어요', error);
    return null;
  }
  return data;
}

/**
 * Supabase 가 주는 영어 메시지를 사용자용 한국어로 바꾼다.
 *
 * **설정이 틀려서 나는 오류는 사용자가 할 수 있는 일이 없다.** 예전에는 여기서
 * "Supabase 대시보드에서 …" 를 그대로 돌려줘서, 실사용자에게 대시보드를 열라고
 * 말하고 있었다. 운영자용 단서는 reportError 로 내리고(릴리스에서는 Sentry 로 간다)
 * 화면에는 사용자가 실제로 할 수 있는 말만 남긴다.
 */
// provider 는 **사용자에게 보이는 이름**이다. 화면이 「카카오」라고 부르므로
// (KakaoLoginButton 의 accessibilityLabel) 여기서도 같은 말을 쓴다.
// Apple 은 애플 버튼이 「Apple로 계속하기」라고 적으므로 그대로 둔다.
function describeAuthError(message: string, provider = '카카오'): string {
  if (/Invalid login credentials/i.test(message)) {
    return '이메일이나 비밀번호가 맞지 않아요.';
  }
  if (/User already registered|already been registered/i.test(message)) {
    return '이미 가입된 이메일이에요. 로그인해 주세요.';
  }
  if (/Email not confirmed/i.test(message)) {
    return '메일 확인이 필요한 계정이에요. 가입할 때 받은 메일을 확인해 주세요.';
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
    reportError(`[설정] ${provider} 프로바이더가 꺼져 있어요 — Authentication → Providers 에서 켜세요.`);
    // 로그인 화면에 카카오·Apple·이메일 세 길이 있으므로 실제로 갈 곳이 있다.
    return `지금은 ${provider} 로그인을 쓸 수 없어요. 다른 방법으로 로그인해 주세요.`;
  }
  if (/redirect|not allowed/i.test(message)) {
    reportError('[설정] 로그인 주소가 등록되지 않았어요 — URL Configuration → Redirect URLs 를 확인하세요.');
    return '지금은 로그인할 수 없어요. 잠시 후 다시 시도해 주세요.';
  }
  if (/signups not allowed|Signups not allowed/i.test(message)) {
    reportError('[설정] 가입이 막혀 있어요 — Authentication → Allow new users to sign up 을 켜세요.');
    return '지금은 새로 가입할 수 없어요. 잠시 후 다시 시도해 주세요.';
  }
  return '로그인에 실패했어요. 잠시 후 다시 시도해 주세요.';
}
