import '../global.css';

import { Archivo_700Bold } from '@expo-google-fonts/archivo/700Bold';
import * as Sentry from '@sentry/react-native';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SetupNeeded } from '@/components/SetupNeeded';
import { useModeration } from '@/hooks/useModeration';
import { useNotificationRouting } from '@/hooks/useNotificationRouting';
import { usePushRegistration } from '@/hooks/usePushRegistration';
import { env } from '@/lib/env';
import { scrubBreadcrumb, scrubEvent } from '@/lib/report';
import { useAuthStore } from '@/stores/authStore';
import { useOnboardingStore } from '@/stores/onboardingStore';

// 모듈 최상위에서 — 아래 isConfigured 분기보다 먼저여야 SetupNeeded 경로도 계측된다.
// 수집 범위는 처리방침 1-4 에 공개한 약속이라, 바꾸면 docs/legal/README.md 의 연동 규칙대로
// 문서도 같이 고친다 (docs/sentry.md 5장).
Sentry.init({
  // DSN 은 EAS 의 production 환경에만 있다 — 개발·preview·로컬 빌드는 여기서 꺼진다.
  // !__DEV__ 는 누가 .env 에 DSN 을 넣었을 때의 이중 안전장치.
  dsn: env.sentryDsn ?? undefined,
  enabled: !!env.sentryDsn && !__DEV__,
  environment: 'production',

  // 이용자 식별자를 붙이지 않기로 했다. IP·쿠키·기기명도 함께 꺼진다.
  sendDefaultPii: false,

  // 무료 한도: 스팬 5M/월. 사용자 22명 규모라 1.0 이어도 한참 남는다.
  tracesSampleRate: 1.0,
  enableLogs: true,

  // 리플레이만 50건/월이라 조인다. 정상 세션은 안 찍고 에러 때만 남긴다.
  replaysSessionSampleRate: 0,
  replaysOnErrorSampleRate: 1.0,

  integrations: [
    Sentry.expoRouterIntegration(), // reactNavigationIntegration 은 따로 넣지 않는다
    // 닉네임·후보 이름·그룹 이름이 화면에 그대로 있어서 전부 가린다.
    Sentry.mobileReplayIntegration({ maskAllText: true, maskAllImages: true }),
  ],

  // UUID 와 hint 를 보내기 직전에 한 번 더 지운다 (src/lib/report.ts).
  beforeSend: scrubEvent,
  beforeSendTransaction: scrubEvent,
  beforeBreadcrumb: scrubBreadcrumb,
});

/** 모든 화면이 공유하는 헤더 모양 */
const headerStyle = {
  headerStyle: { backgroundColor: '#FFF9F6' },
  headerTintColor: '#1F2430',
  headerTitleStyle: { fontWeight: '600' as const },
  headerShadowVisible: false,
  // 라벨 없이 화살표만. title 을 안 준 라우트는 세그먼트명("(tabs)")이 그대로 노출되고,
  // group/[id] 처럼 title 이 빈 화면도 있어 라벨을 일관되게 만들 방법이 없다.
  headerBackButtonDisplayMode: 'minimal' as const,
  contentStyle: { backgroundColor: '#FFF9F6' },
};

export default Sentry.wrap(RootLayout);

function RootLayout() {
  const status = useAuthStore((state) => state.status);
  const initialize = useAuthStore((state) => state.initialize);

  // 티켓의 숫자 전용 서체. config plugin 이 아니라 런타임 로딩인 이유는 Expo Go 다 —
  // plugin 방식은 네이티브 빌드를 요구해서 Expo Go 에서는 폰트가 안 뜬다.
  // 실패해도 화면을 막지 않는다. 시스템 폰트로 떨어질 뿐이고, 티켓은 그래도 읽힌다.
  const [fontsLoaded, fontError] = useFonts({ Archivo_700Bold });

  const onboardingSeen = useOnboardingStore((state) => state.seen);
  const loadOnboarding = useOnboardingStore((state) => state.load);

  // initialize 는 구독 해제 함수를 돌려준다.
  useEffect(() => initialize(), [initialize]);
  useEffect(() => void loadOnboarding(), [loadOnboarding]);

  const signedIn = status === 'signedIn';
  usePushRegistration(signedIn);
  useNotificationRouting(signedIn);
  // 신고·차단 목록. 후보·정하기·일정·이름 어디서나 필요해서 여기서 한 번만 읽는다.
  useModeration(signedIn);

  if (!env.isConfigured) {
    return (
      <SafeAreaProvider>
        <SetupNeeded />
      </SafeAreaProvider>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        {/* 온보딩 플래그를 읽기 전에 화면을 정하면 로그인 화면이 한 번 스쳤다 사라진다. */}
        {status === 'loading' || onboardingSeen === null || !(fontsLoaded || fontError) ? (
          <SplashView />
        ) : (
          <RootStack signedIn={signedIn} onboarded={onboardingSeen} />
        )}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function RootStack({ signedIn, onboarded }: { signedIn: boolean; onboarded: boolean }) {
  return (
    <Stack screenOptions={headerStyle}>
      {/* 로그인한 사람만 볼 수 있는 화면들 */}
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="create-group"
          options={{ title: '새 그룹 만들기', presentation: 'modal' }}
        />
        <Stack.Screen name="join" options={{ title: '초대코드로 참여', presentation: 'modal' }} />
        <Stack.Screen name="notifications" options={{ title: '알림' }} />
        <Stack.Screen name="blocked" options={{ title: '차단한 사용자' }} />
        {/* 그룹 홈은 브랜드 색 머리를 상태바까지 끌어올린다 (features/group/GroupHeader). */}
        <Stack.Screen name="group/[id]/index" options={{ headerShown: false }} />
        {/* 그룹 정보도 상태 색을 상태바까지 올린다 (features/group/GroupInfoHeader). */}
        <Stack.Screen name="group/[id]/settings" options={{ headerShown: false }} />
        {/* 화면 안 첫 라벨이 "무엇을 정할까요?" 라 헤더는 다른 문장을 쓴다 */}
        <Stack.Screen name="group/[id]/new-plan" options={{ title: '다 같이 정해요' }} />
        {/* 정하기 상세도 상태 색을 상태바까지 올린다 (features/plan/PlanHeader). */}
        <Stack.Screen name="group/[id]/plan/[planId]/index" options={{ headerShown: false }} />
        <Stack.Screen name="group/[id]/plan/[planId]/add-option" options={{ title: '후보 올리기' }} />
        <Stack.Screen name="group/[id]/plan/[planId]/edit" options={{ title: '정하기 고치기' }} />
        <Stack.Screen
          name="event/new"
          options={{ title: '일정 추가', presentation: 'modal' }}
        />
      </Stack.Protected>

      {/* 처음 온 사람. 로그인한 사람에게는 다시 보여 주지 않는다 */}
      <Stack.Protected guard={!signedIn && !onboarded}>
        <Stack.Screen name="(auth)/onboarding" options={{ headerShown: false }} />
      </Stack.Protected>

      {/* 로그인 전 */}
      <Stack.Protected guard={!signedIn && onboarded}>
        <Stack.Screen name="(auth)/login" options={{ headerShown: false }} />
        {/* 로그인 화면의 「이메일로 계속하기」가 여는 곳. 헤더 뒤로가기가 복귀 경로다. */}
        <Stack.Screen name="(auth)/email" options={{ title: '이메일로 계속하기' }} />
      </Stack.Protected>
    </Stack>
  );
}

function SplashView() {
  return (
    <View className="flex-1 items-center justify-center bg-surface-sunken">
      <ActivityIndicator color="#F4603C" />
    </View>
  );
}
