import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState, Loading } from '@/components/ui';
import { openNotificationTarget } from '@/hooks/useNotificationRouting';
import { assertNever } from '@/lib/exhaustive';
import { formatRelativePast } from '@/lib/format';
import {
  selectUnreadCount,
  useNotificationStore,
  type NotificationItem,
} from '@/stores/notificationStore';

// 알림함만 목록이 화면 끝까지 닿는 모양이라(행마다 구분선) Screen 의 좌우 여백을 쓰지 않는다.

export default function NotificationsScreen() {
  const router = useRouter();

  const items = useNotificationStore((state) => state.items);
  const loading = useNotificationStore((state) => state.loading);
  const unreadCount = useNotificationStore(selectUnreadCount);
  const fetchNotifications = useNotificationStore((state) => state.fetchNotifications);
  const markRead = useNotificationStore((state) => state.markRead);
  const markAllRead = useNotificationStore((state) => state.markAllRead);

  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void fetchNotifications().catch(() => undefined);
    }, [fetchNotifications]),
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await fetchNotifications();
    } catch {
      // 당겨서 새로고침은 실패해도 조용히 둔다. 목록은 그대로 남는다.
    } finally {
      setRefreshing(false);
    }
  };

  const handleAllRead = async () => {
    try {
      await markAllRead();
    } catch (caught) {
      Alert.alert('앗', caught instanceof Error ? caught.message : '읽음 표시를 하지 못했어요');
    }
  };

  const handleOpen = (item: NotificationItem) => {
    void markRead(item.id);
    openNotificationTarget(router, { planId: item.planId, groupId: item.groupId });
  };

  const firstLoad = loading && items.length === 0;

  return (
    <SafeAreaView className="flex-1 bg-surface-sunken" edges={['left', 'right']}>
      <Stack.Screen options={{ title: '알림' }} />

      {/*
        헤더 우측에 두면 iOS 26 이 알약 배경을 씌워 배지처럼 보인다.
        목록 첫 줄로 내리면 그 배경이 없어지고, 왼쪽 개수가 버튼이 무엇을 하는지 대신 말해 준다.

        조건이 unreadCount 가 아니라 items.length 인 이유: 다 읽었다고 바가 사라지면
        마지막 하나를 읽는 순간 리스트가 위로 튄다. 바는 두고 버튼만 재운다.
      */}
      {items.length > 0 ? (
        <View className="flex-row items-center justify-between border-b border-surface-border bg-surface px-5 py-3">
          <Text
            className={`text-[13px] font-semibold ${
              unreadCount === 0 ? 'text-ink-subtle' : 'text-ink-muted'
            }`}
          >
            안 읽음 {unreadCount}개
          </Text>

          <Pressable
            onPress={() => void handleAllRead()}
            disabled={unreadCount === 0}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={
              unreadCount === 0
                ? '모두 읽음 — 안 읽은 알림이 없어요'
                : `알림 ${unreadCount}개 모두 읽음으로 표시`
            }
            className={unreadCount === 0 ? 'py-1' : 'py-1 active:opacity-60'}
          >
            <Text
              className={`text-sm font-semibold ${
                unreadCount === 0 ? 'text-ink-subtle' : 'text-brand-600'
              }`}
            >
              모두 읽음
            </Text>
          </Pressable>
        </View>
      ) : null}

      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor="#F4603C" />
        }
        ListEmptyComponent={
          firstLoad ? (
            <Loading />
          ) : (
            <EmptyState
              emoji="🔔"
              title="새 소식이 없어요"
              description={'후보가 올라오거나 마감이 다가오면\n여기로 알려 드릴게요.'}
            />
          )
        }
        renderItem={({ item }) => <NotificationRow item={item} onPress={() => handleOpen(item)} />}
      />
    </SafeAreaView>
  );
}

function NotificationRow({ item, onPress }: { item: NotificationItem; onPress: () => void }) {
  const look = describeKind(item);
  const unread = item.readAt === null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className={`flex-row gap-3.5 border-b border-surface-border px-5 py-4 active:opacity-70 ${
        unread ? 'bg-brand-50' : ''
      }`}
    >
      <View className={`h-10 w-10 items-center justify-center rounded-xl ${look.box}`}>
        <Ionicons name={look.icon} size={19} color={look.iconColor} />
      </View>

      <View className="flex-1 gap-1">
        <View className="flex-row items-center gap-1.5">
          <Text className={`text-[13px] font-semibold ${look.groupColor}`} numberOfLines={1}>
            {item.groupName ?? '지난 그룹'}
          </Text>
          {item.kind === 'tie' ? (
            <View className="rounded-full bg-brand-100 px-2 py-0.5">
              <Text className="text-[11px] font-semibold text-brand-800">방장</Text>
            </View>
          ) : null}
        </View>

        <Text className={`text-[15px] leading-5 ${unread ? 'text-ink' : 'text-ink-muted'}`}>
          {item.body}
        </Text>

        <Text className="text-xs text-ink-subtle">{formatRelativePast(item.createdAt)}</Text>
      </View>

      {unread ? <View className="mt-1.5 h-2 w-2 rounded-full bg-brand-500" /> : null}
    </Pressable>
  );
}

interface RowLook {
  box: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  groupColor: string;
}

function describeKind(item: NotificationItem): RowLook {
  // "정해졌어요" 와 "못 정했어요" 는 둘 다 kind='resolved' 로 온다.
  // DB 가 data.outcome 으로만 나누므로 여기서도 그 값을 봐야 한다.
  if (item.kind === 'resolved' && item.outcome === 'no_winner') {
    return {
      box: 'bg-surface-sunken border border-surface-border',
      icon: 'help-outline',
      iconColor: '#898F9A',
      groupColor: 'text-ink-muted',
    };
  }

  switch (item.kind) {
    // 정하기가 열렸다는 신호. 「후보를 올려 주세요」가 본문이라 아이콘도 시작을 가리킨다.
    case 'new_plan':
      return {
        box: 'bg-brand-100',
        icon: 'sparkles-outline',
        iconColor: '#B9351A',
        groupColor: 'text-brand-700',
      };
    case 'new_option':
      return { box: 'bg-brand-100', icon: 'add', iconColor: '#B9351A', groupColor: 'text-brand-700' };
    case 'closing_soon':
      return {
        box: 'bg-brand-100',
        icon: 'time-outline',
        iconColor: '#932E19',
        groupColor: 'text-brand-700',
      };
    case 'resolved':
      return {
        box: 'bg-accent-100',
        icon: 'checkmark',
        iconColor: '#118069',
        groupColor: 'text-accent-700',
      };
    case 'tie':
      return {
        box: 'bg-brand-100',
        icon: 'warning-outline',
        iconColor: '#932E19',
        groupColor: 'text-brand-700',
      };

    // 서버가 앱보다 먼저 종류를 늘릴 수 있다. 본문(item.body)은 서버가 준 문자열이라
    // 종류를 몰라도 그대로 읽히고, 눌러서 이동도 된다 — 아이콘만 밋밋해진다.
    default: {
      assertNever(item.kind);
      return {
        box: 'bg-surface-sunken border border-surface-border',
        icon: 'notifications-outline',
        iconColor: '#898F9A',
        groupColor: 'text-ink-muted',
      };
    }
  }
}
