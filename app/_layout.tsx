import '../global.css';

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SetupNeeded } from '@/components/SetupNeeded';
import { useNotificationRouting } from '@/hooks/useNotificationRouting';
import { usePushRegistration } from '@/hooks/usePushRegistration';
import { env } from '@/lib/env';
import { useAuthStore } from '@/stores/authStore';

/** 모든 화면이 공유하는 헤더 모양 */
const headerStyle = {
  headerStyle: { backgroundColor: '#FFF9F6' },
  headerTintColor: '#1F2430',
  headerTitleStyle: { fontWeight: '600' as const },
  headerShadowVisible: false,
  contentStyle: { backgroundColor: '#FFF9F6' },
};

export default function RootLayout() {
  const status = useAuthStore((state) => state.status);
  const initialize = useAuthStore((state) => state.initialize);

  // initialize 는 구독 해제 함수를 돌려준다.
  useEffect(() => initialize(), [initialize]);

  const signedIn = status === 'signedIn';
  usePushRegistration(signedIn);
  useNotificationRouting(signedIn);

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
        {status === 'loading' ? <SplashView /> : <RootStack signedIn={signedIn} />}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function RootStack({ signedIn }: { signedIn: boolean }) {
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
        <Stack.Screen name="group/[id]/index" options={{ title: '' }} />
        {/* 타이틀은 방장/멤버에 따라 화면 안에서 바꾼다 */}
        <Stack.Screen name="group/[id]/settings" options={{ title: '그룹 정보' }} />
        <Stack.Screen name="group/[id]/new-plan" options={{ title: '무엇을 정할까요?' }} />
        <Stack.Screen name="group/[id]/plan/[planId]/index" options={{ title: '' }} />
        <Stack.Screen name="group/[id]/plan/[planId]/add-option" options={{ title: '후보 올리기' }} />
        <Stack.Screen
          name="event/new"
          options={{ title: '일정 추가', presentation: 'modal' }}
        />
      </Stack.Protected>

      {/* 로그인 전 */}
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)/login" options={{ headerShown: false }} />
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
