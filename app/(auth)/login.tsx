import { Ionicons } from '@expo/vector-icons';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Checkbox } from '@/components/ui';
import { KakaoLoginButton, LoginHero } from '@/features/auth';
import { PRIVACY_URL, TERMS_URL, openLegal } from '@/lib/legal';
import { markTermsAgreed, useAuthStore } from '@/stores/authStore';

// 웹에서 로그인 팝업이 스스로 닫히도록.
WebBrowser.maybeCompleteAuthSession();

// ============================================================
// 로그인 (시안 「다정해 로그인 B3 최종」).
//
// 위는 브랜드 선언, 아래는 흰 시트에 들어갈 방법만. 이메일 폼은 이 화면에 두지 않고
// (auth)/email 로 내보냈습니다 — 처음 오는 사람에게 입력란부터 들이밀지 않기 위해서고,
// 소셜로 시작하면 계정이 없어도 자동으로 만들어지므로 회원가입 화면도 따로 없습니다.
//
// 하단 시트는 애니메이션 대상이 아닙니다. 히어로가 1.1초 동안 들어오는 사이에도
// 버튼은 처음부터 눌려야 합니다.
//
// 동의 체크박스가 세 경로를 모두 막습니다. App Store 지침 1.2 는 UGC 앱에
// "불쾌한 콘텐츠 무관용 정책에 대한 이용자 동의" 를 요구하는데, 소셜 로그인은
// 계정이 없으면 자동으로 만들어져 별도 가입 화면이 없습니다 — 즉 **여기가
// 가입 시점**이라 동의도 여기서 받아야 합니다.
// (동의 화면을 따로 만들면 app/_layout.tsx 한 곳뿐인 라우팅 가드가 둘이 됩니다.)
// ============================================================

/** 안전영역이 0인 기기에서도 시트가 바닥에 붙지 않게. Sheet.tsx 의 MIN_BOTTOM 과 같은 이유. */
const MIN_BOTTOM = 24;

export default function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const signInWithKakao = useAuthStore((state) => state.signInWithKakao);
  const signInWithApple = useAuthStore((state) => state.signInWithApple);
  const signingIn = useAuthStore((state) => state.signingIn);

  const [error, setError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);

  // iOS 13+ 에서만 뜹니다. 안드로이드에는 아예 그리지 않습니다 — App Store 4.8 은
  // iOS 요구사항이고, 눌러도 안 되는 버튼을 두는 쪽이 더 나쁩니다.
  const [appleReady, setAppleReady] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let cancelled = false;
    void AppleAuthentication.isAvailableAsync().then((ok) => {
      if (!cancelled) setAppleReady(ok);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleApple = async () => {
    setError(null);
    markTermsAgreed();
    try {
      await signInWithApple();
      // 취소는 조용히 돌아옵니다 (authStore 의 ERR_REQUEST_CANCELED 처리).
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '로그인에 실패했어요');
    }
  };

  const handleKakao = async () => {
    setError(null);
    markTermsAgreed();
    try {
      await signInWithKakao();
      // 성공하면 onAuthStateChange 가 세션을 잡고 화면이 알아서 넘어간다.
      // 사용자가 브라우저를 그냥 닫은 경우는 에러가 아니라 조용히 돌아온다 (authStore).
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '로그인에 실패했어요');
    }
  };

  return (
    // bottom 을 빼고 시트가 직접 inset 을 먹는다 — 안전영역이 0일 때 최소값을 주기 위해서.
    <SafeAreaView className="flex-1 bg-brand-50" edges={['top', 'left', 'right']}>
      <View className="flex-1 items-center justify-center px-7">
        <LoginHero />
      </View>

      <View
        className="gap-3 rounded-t-[28px] border-t border-surface-border bg-surface px-6 pt-6"
        style={{ paddingBottom: Math.max(insets.bottom, MIN_BOTTOM) }}
      >
        {error ? (
          <View className="rounded-xl border border-brand-200 bg-brand-50 p-3">
            <Text className="text-sm leading-5 text-brand-700">{error}</Text>
          </View>
        ) : null}

        <ConsentNote checked={agreed} onChange={setAgreed} />

        {/* 동의 전에는 세 경로를 모두 막는다. 흐리게만 두면 눌러 보고 아무 일도
            안 일어나 고장으로 읽히므로, 체크박스를 버튼 **위**에 둔다. */}
        <KakaoLoginButton
          loading={signingIn}
          onPress={agreed ? () => void handleKakao() : undefined}
          disabled={!agreed}
        />

        {/* 애플이 제공하는 버튼을 그대로 씁니다. 임의 디자인 버튼은 심사에서 걸리고,
            라벨·서체·로고 여백·현지화를 OS 가 알아서 그립니다
            (한국어 기기에서 「Apple로 계속하기」). 폰트 크기는 prop 이 없습니다 —
            높이에서 파생되므로 style 의 height 로만 움직입니다.

            ⚠️ 높이 56 을 낮추지 마세요. HIG 가 "no smaller than other sign-in buttons"
            를 요구해서, 카카오 버튼(h-14 = 56)보다 작아지면 위반입니다. 줄이려면 둘 다.
            radius 12 는 카카오 가이드 본문의 문구값("컨테이너 박스의 radius는 12 픽셀")에
            맞춘 것입니다. 애플은 반경을 지정하지 않고 "Adjust the corner radius to match the
            appearance of other buttons in your app" 이라 자유로운데, 나란히 붙은 두 버튼의
            모서리가 다르면 눈에 띄므로 카카오 쪽에 맞춥니다. 카카오 버튼과 같은 값을
            유지하세요 — 한쪽만 바꾸면 어긋나 보입니다 (KakaoLoginButton.tsx 주석 참고).

            네이티브 뷰라 너비를 명시합니다. 로딩 prop 이 없어서 진행 중에는 감싸서 막습니다. */}
        {appleReady ? (
          <View
            pointerEvents={signingIn || !agreed ? 'none' : 'auto'}
            className={signingIn || !agreed ? 'opacity-40' : ''}
          >
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
              cornerRadius={12}
              style={{ width: '100%', height: 56 }}
              onPress={() => void handleApple()}
            />
          </View>
        ) : null}

        <Pressable
          onPress={agreed ? () => router.push('/email') : undefined}
          disabled={!agreed}
          accessibilityRole="button"
          accessibilityState={{ disabled: !agreed }}
          className={`flex-row items-center justify-center gap-1.5 py-3 ${
            agreed ? 'active:opacity-60' : 'opacity-40'
          }`}
        >
          <Ionicons name="mail-outline" size={17} color="#6B7280" />
          <Text className="text-[15px] font-semibold text-ink-muted">이메일로 계속하기</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

/**
 * 무관용 정책 동의.
 *
 * 줄 수를 제한하지 않습니다 — 기기 글꼴을 키우면 잘립니다.
 *
 * 문서가 둘이라 밑줄 두 곳이 각각 다른 주소로 갑니다. 그래서 줄 전체를 Pressable 로
 * 감싸지 않고 중첩 Text 에 onPress 를 겁니다 (Checkbox 가 네모칸과 문구를 형제로
 * 두는 것도 같은 이유 — 링크를 누를 때 체크가 토글되면 안 됩니다).
 *
 * 「무관용」 문장을 빼지 마세요. App Store 지침 1.2 가 요구하는 문구입니다.
 */
function ConsentNote({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <View className="px-1 pb-1">
      <Checkbox
        checked={checked}
        onChange={onChange}
        accessibilityLabel="이용약관과 개인정보 처리방침, 불쾌한 콘텐츠 무관용 원칙에 동의"
      >
        <Text className="text-[12px] leading-[19px] text-ink-muted">
          <Text
            className="underline"
            accessibilityRole="link"
            onPress={TERMS_URL ? () => openLegal(TERMS_URL) : undefined}
          >
            이용약관
          </Text>
          과{' '}
          <Text
            className="underline"
            accessibilityRole="link"
            onPress={PRIVACY_URL ? () => openLegal(PRIVACY_URL) : undefined}
          >
            개인정보 처리방침
          </Text>
          에 동의해요. 욕설·혐오·선정적인 내용과 괴롭힘에는 무관용 원칙이 적용돼요.
        </Text>
      </Checkbox>
    </View>
  );
}
