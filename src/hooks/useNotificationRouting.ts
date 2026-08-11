import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';

/**
 * 알림을 눌렀을 때 해당 투표 화면으로 데려간다.
 * Edge Function 이 data 에 planId / groupId 를 실어 보낸다.
 */
export function useNotificationRouting(enabled: boolean) {
  const router = useRouter();

  useEffect(() => {
    if (!enabled) return;

    const openFromData = (data: unknown) => {
      if (!data || typeof data !== 'object') return;
      const { planId, groupId } = data as { planId?: string; groupId?: string };

      if (planId && groupId) {
        router.push({
          pathname: '/group/[id]/plan/[planId]',
          params: { id: groupId, planId },
        });
      } else if (groupId) {
        router.push({ pathname: '/group/[id]', params: { id: groupId } });
      }
    };

    // 알림을 눌러서 앱이 켜진 경우
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) openFromData(response.notification.request.content.data);
    });

    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      openFromData(response.notification.request.content.data);
    });

    return () => subscription.remove();
  }, [enabled, router]);
}
