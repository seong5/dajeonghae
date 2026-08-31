import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';

import { Wordmark } from '@/components/ui';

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
          // title 은 탭바 라벨용. 워드마크와 알림 종은 화면이 직접 그린다
          // (features/home/HomeHeader) — 헤더 타이틀은 iOS 에서 가운데로 가는데
          // 워드마크는 왼쪽에 서야 한다.
          title: '다정해',
          headerShown: false,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home-outline" color={color} size={size} />
          ),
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
