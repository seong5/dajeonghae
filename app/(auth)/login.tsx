import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { LoginHero, SocialButton } from '@/features/auth';
import { PRIVACY_URL, TERMS_URL, openLegal } from '@/lib/legal';
import { useAuthStore } from '@/stores/authStore';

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
// ============================================================

/** 안전영역이 0인 기기에서도 시트가 바닥에 붙지 않게. Sheet.tsx 의 MIN_BOTTOM 과 같은 이유. */
const MIN_BOTTOM = 24;

export default function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const signInWithKakao = useAuthStore((state) => state.signInWithKakao);
  const signingIn = useAuthStore((state) => state.signingIn);

  const [error, setError] = useState<string | null>(null);

  const handleKakao = async () => {
    setError(null);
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

        <SocialButton
          provider="kakao"
          label="카카오로 시작하기"
          loading={signingIn}
          onPress={() => void handleKakao()}
        />

        {/* Apple 로그인은 아직 경로가 없습니다. iOS 에 카카오를 열고 스토어에 올리는
            시점에 App Store 4.8 상 필수가 되므로 자리만 남겨 둡니다. */}
        <SocialButton provider="apple" label="Apple로 시작하기 (준비 중)" disabled />

        <Pressable
          onPress={() => router.push('/email')}
          accessibilityRole="button"
          className="flex-row items-center justify-center gap-1.5 py-3 active:opacity-60"
        >
          <Ionicons name="mail-outline" size={17} color="#6B7280" />
          <Text className="text-[15px] font-semibold text-ink-muted">이메일로 계속하기</Text>
        </Pressable>

        <PolicyNote />
      </View>
    </SafeAreaView>
  );
}

/**
 * 시안은 한 줄이지만 줄 수를 제한하지 않습니다 — 기기 글꼴을 키우면 잘립니다.
 *
 * 문서가 둘이라 밑줄 두 곳이 각각 다른 주소로 갑니다. 그래서 줄 전체를 Pressable 로
 * 감싸지 않고 중첩 Text 에 onPress 를 겁니다. 아직 발행 전이라(주소가 빈 문자열)
 * onPress 가 undefined 가 되어 그동안은 누를 수 없는 안내 문구로 보입니다.
 */
function PolicyNote() {
  return (
    <View className="px-2 pt-1">
      <Text className="text-center text-[11px] leading-[18px] text-ink-muted">
        시작 전에{' '}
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
        을 확인해 주세요
      </Text>
    </View>
  );
}
