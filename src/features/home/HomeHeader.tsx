import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Wordmark } from '@/components/ui';
import { greetingLead } from '@/lib/format';
import { useAuthStore } from '@/stores/authStore';
import { selectUnreadCount, useNotificationStore } from '@/stores/notificationStore';

/**
 * 홈의 머리.
 *
 * 네비 헤더를 안 쓰는 이유는 정렬입니다 — iOS 의 헤더 타이틀은 가운데로 가는데 워드마크는
 * 왼쪽에 서야 합니다. 나머지 화면들도 이미 자기 머리를 그리고 있어 결도 맞습니다.
 */
export function HomeHeader() {
  const insets = useSafeAreaInsets();
  const profile = useAuthStore((state) => state.profile);

  return (
    <View className="px-5" style={{ paddingTop: insets.top }}>
      <View className="h-[52px] flex-row items-center">
        <Wordmark label="다정해" />
        <View className="flex-1" />
        <NotificationBell />
      </View>

      {/* 로그인 화면(login.tsx)과 같은 골격·같은 강조를 쓰되, 앞부분만 시간대로 바꾼다.
          로그인은 처음 만나는 브랜드 선언이라 태그라인 원문을 그대로 두고,
          홈은 매일 보는 인사라 그날 그 시간에 할 법한 고민을 건넨다. */}
      <Text className="pb-1 text-[15px] leading-5 text-ink-muted">
        {profile?.nickname ? `${profile.nickname}님, ` : ''}
        {greetingLead()},{' '}
        {/* 앞 세 글자는 로고 그대로 — 다·해는 먹색, 정은 코랄(Wordmark 와 같은 brand-500).
            어미 「요」만 문장 톤(ink-muted)으로 낮춰, 로고가 문장 안에 얹힌 것처럼 읽히게 한다.
            brand-500 은 배경(#FFF9F6) 대비 3.06:1 로 본문 기준(4.5)에 못 미치지만,
            브랜드 색을 로고와 어긋나게 두지 않기로 한 선택이다
            (tailwind.config.js 의 brand-500 주석과 같은 판단). 한 글자짜리 장식이고
            문장의 뜻은 나머지 글자로 읽힌다. */}
        <Text className="font-semibold">
          <Text className="text-ink">다</Text>
          <Text className="text-brand-500">정</Text>
          <Text className="text-ink">해</Text>
          <Text className="text-ink-muted">요</Text>
        </Text>
      </Text>
    </View>
  );
}

/** 알림함 진입점. 안 읽은 게 있으면 개수를 얹는다. */
function NotificationBell() {
  const router = useRouter();
  const unreadCount = useNotificationStore(selectUnreadCount);

  return (
    <Pressable
      onPress={() => router.push('/notifications')}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel={unreadCount > 0 ? `알림 ${unreadCount}건` : '알림'}
    >
      <Ionicons name="notifications-outline" size={24} color="#1F2430" />

      {unreadCount > 0 ? (
        // 배경색 링을 둘러 배지를 종에서 떼어 놓는다.
        <View className="absolute -right-1.5 -top-1 h-4 min-w-[16px] items-center justify-center rounded-full border-[1.5px] border-surface-sunken bg-brand-500 px-1">
          <Text className="text-[10px] font-bold text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
