import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';

type Router = ReturnType<typeof useRouter>;

export interface NotificationTarget {
  planId?: string | null;
  groupId?: string | null;
}

/**
 * 알림 하나를 눌렀을 때 어디로 갈지.
 *
 * 푸시를 눌러 들어오는 길과 알림함에서 눌러 들어가는 길이 서로 달라지면 안 되므로
 * 규칙은 여기 한 곳에만 둔다.
 */
export function openNotificationTarget(router: Router, target: NotificationTarget): void {
  const { planId, groupId } = target;

  if (planId && groupId) {
    router.push({ pathname: '/group/[id]/plan/[planId]', params: { id: groupId, planId } });
  } else if (groupId) {
    router.push({ pathname: '/group/[id]', params: { id: groupId } });
  }
}

/** 알림 payload(jsonb 그대로)에서 이동에 필요한 값만 꺼낸다. */
export function readNotificationTarget(data: unknown): NotificationTarget {
  if (!data || typeof data !== 'object') return {};
  const { planId, groupId } = data as NotificationTarget;
  return {
    planId: typeof planId === 'string' ? planId : null,
    groupId: typeof groupId === 'string' ? groupId : null,
  };
}

/** 푸시 알림을 눌렀을 때 해당 화면으로 데려간다. */
export function useNotificationRouting(enabled: boolean) {
  const router = useRouter();

  useEffect(() => {
    if (!enabled) return;

    const open = (data: unknown) => openNotificationTarget(router, readNotificationTarget(data));

    // 알림을 눌러서 앱이 켜진 경우
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) open(response.notification.request.content.data);
    });

    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      open(response.notification.request.content.data);
    });

    return () => subscription.remove();
  }, [enabled, router]);
}
