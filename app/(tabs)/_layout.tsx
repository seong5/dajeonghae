import { Ionicons } from '@expo/vector-icons';
import { Tabs, useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Wordmark } from '@/components/ui';
import { selectUnreadCount, useNotificationStore } from '@/stores/notificationStore';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: '#FFF9F6' },
        headerShadowVisible: false,
        headerTitleStyle: { fontWeight: '600' },
        tabBarActiveTintColor: '#F4603C',
        // 라벨이 10~12px 텍스트라 아이콘 기준(3:1)이 아니라 본문 기준이 필요하다.
        tabBarInactiveTintColor: '#6B7280',
        tabBarStyle: { backgroundColor: '#FFFFFF', borderTopColor: '#F0E7E2' },
        sceneStyle: { backgroundColor: '#FFF9F6' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          // title 은 탭바 라벨용. 헤더만 워드마크로 덮는다.
          title: '다정해',
          headerTitle: () => <Wordmark label="다정해" />,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="people-outline" color={color} size={size} />
          ),
          headerRight: () => <NotificationBell />,
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: '다모여',
          headerTitle: () => <Wordmark label="다모여" />,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="calendar-outline" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: '마이',
          // 화면 안에 큰 "마이페이지" 타이틀을 두므로 네비 헤더는 숨긴다 (와이어프레임 11a)
          headerShown: false,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-outline" color={color} size={size} />
          ),
        }}
      />
    </Tabs>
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
      className="mr-4"
    >
      <Ionicons name="notifications-outline" size={22} color="#1F2430" />

      {unreadCount > 0 ? (
        <View className="absolute -right-1.5 -top-1 h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-500 px-1">
          <Text className="text-[10px] font-bold text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
