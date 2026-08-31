import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';

// ============================================================
// 푸시 토큰 등록.
//
// 알림은 "새 후보 / 마감 임박 / 최종 확정 / 동점" 네 가지뿐입니다.
// 투표할 때마다 보내지 않습니다 (스팸 방지 — 큐 테이블 설계 참고).
//
// 원격 푸시는 조건이 까다로워서, 안 되는 환경에서는 조용히 넘어갑니다:
//   - SDK 53 부터 Expo Go(Android) 에서 원격 푸시 불가 → development build 필요
//   - 시뮬레이터/에뮬레이터에서는 토큰이 발급되지 않음
//   - app.json 의 extra.eas.projectId 가 비어 있으면 토큰을 만들 수 없음
// ============================================================

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    // SDK 57 기준 필드명. 예전 shouldShowAlert 는 없어졌습니다.
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

function getProjectId(): string | null {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  return projectId && projectId.trim() ? projectId.trim() : null;
}

/** 지금 환경에서 원격 푸시를 받을 수 있는지. 안 되면 이유를 돌려준다. */
export function describePushAvailability(): { available: boolean; reason?: string } {
  if (!Device.isDevice) {
    return { available: false, reason: '시뮬레이터에서는 푸시 알림을 받을 수 없어요' };
  }
  if (
    Platform.OS === 'android' &&
    Constants.executionEnvironment === ExecutionEnvironment.StoreClient
  ) {
    return {
      available: false,
      reason: 'Expo Go 에서는 안드로이드 푸시를 받을 수 없어요 (개발 빌드가 필요해요)',
    };
  }
  if (!getProjectId()) {
    return { available: false, reason: 'app.json 의 EAS projectId 가 아직 비어 있어요' };
  }
  return { available: true };
}

async function registerPushToken(): Promise<void> {
  const projectId = getProjectId();
  if (!projectId) return;

  if (Platform.OS === 'android') {
    // 안드로이드 8.0+ 는 채널이 없으면 알림이 뜨지 않는다.
    // Edge Function 이 channelId: 'default' 로 보내므로 이름을 맞춰 둔다.
    await Notifications.setNotificationChannelAsync('default', {
      name: '다정해 알림',
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#F4603C',
    });
  }

  const existing = await Notifications.getPermissionsAsync();
  let granted = existing.granted;

  if (!granted && existing.canAskAgain) {
    const requested = await Notifications.requestPermissionsAsync();
    granted = requested.granted;
  }
  if (!granted) return;

  const token = await Notifications.getExpoPushTokenAsync({ projectId });

  const { data: auth } = await supabase.auth.getUser();
  const userId = auth.user?.id;
  if (!userId) return;

  const platform = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web';

  // 같은 기기에서 다시 로그인하면 토큰 주인만 바뀌면 된다.
  //
  // 테이블에 직접 upsert 하면 안 된다. onConflict 가 INSERT … ON CONFLICT DO UPDATE 로
  // 풀리는데, 「본인 것만 갱신」 정책의 using 이 **기존 행**(옛 주인)을 검사해 항상 막힌다.
  // 그러면 토큰이 옛 주인에게 남아 그 사람 앞으로 온 알림이 이 기기로 온다.
  // claim_push_token 이 그 재할당만 담당한다 (…_claim_push_token.sql).
  const { error } = await supabase.rpc('claim_push_token', {
    p_token: token.data,
    p_platform: platform,
  });

  if (error) console.warn('푸시 토큰을 저장하지 못했어요', error.code, error.message);
}

/**
 * 로그아웃하기 **전에** 이 기기의 토큰을 지운다.
 *
 * 두 가지를 한 번에 해결한다. 로그아웃한 기기로 알림이 계속 가지 않고, 다음 로그인이
 * 남의 행과 충돌하지 않는다(INSERT 경로로 깨끗이 들어간다). 세션이 살아 있을 때만
 * 지울 수 있으므로 signOut 뒤가 아니라 앞에서 불러야 한다 — 「본인 것만 삭제」 정책.
 *
 * claim_push_token 이 있어서 이게 없어도 결국은 복구되지만, 강제 종료처럼 여기를 못
 * 거치는 경로가 있을 뿐이지 **정상 경로에서는 흔적을 남기지 않는 게 맞다.**
 */
export async function unregisterPushToken(): Promise<void> {
  if (!env.isConfigured) return;
  if (!describePushAvailability().available) return;

  const projectId = getProjectId();
  if (!projectId) return;

  const token = await Notifications.getExpoPushTokenAsync({ projectId });
  const { error } = await supabase.from('push_tokens').delete().eq('token', token.data);

  if (error) console.warn('푸시 토큰을 지우지 못했어요', error.code, error.message);
}

/** 로그인한 뒤에 호출. 조건이 안 되면 아무것도 하지 않는다. */
export function usePushRegistration(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !env.isConfigured) return;
    if (!describePushAvailability().available) return;

    registerPushToken().catch((error) => {
      console.warn('푸시 등록 실패', error);
    });
  }, [enabled]);
}
