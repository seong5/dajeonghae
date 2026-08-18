import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';

import { Button, Card, EmptyState, Loading, Screen } from '@/components/ui';
import { greetingLead } from '@/lib/format';
import { useAuthStore } from '@/stores/authStore';
import { useGroupStore, type GroupSummary } from '@/stores/groupStore';
import { useNotificationStore } from '@/stores/notificationStore';

export default function MyGroupsScreen() {
  const router = useRouter();
  const profile = useAuthStore((state) => state.profile);
  const groups = useGroupStore((state) => state.groups);
  const loading = useGroupStore((state) => state.loading);
  const fetchGroups = useGroupStore((state) => state.fetchGroups);
  const fetchNotifications = useNotificationStore((state) => state.fetchNotifications);

  const [refreshing, setRefreshing] = useState(false);

  // 그룹을 만들거나 참여한 뒤 돌아오면 다시 읽는다.
  // 헤더의 알림 배지도 이 화면에 올 때 같이 맞춘다.
  useFocusEffect(
    useCallback(() => {
      void fetchGroups();
      void fetchNotifications().catch(() => undefined);
    }, [fetchGroups, fetchNotifications]),
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await fetchGroups();
    } finally {
      setRefreshing(false);
    }
  };

  const firstLoad = loading && groups.length === 0;

  return (
    <Screen edges={['left', 'right']}>
      <FlatList
        data={groups}
        keyExtractor={(group) => group.id}
        contentContainerClassName="gap-3 pb-28 pt-2"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor="#F4603C" />
        }
        ListHeaderComponent={
          // 로그인 화면(login.tsx)과 같은 골격·같은 강조를 쓰되, 앞부분만 시간대로 바꾼다.
          // 로그인은 처음 만나는 브랜드 선언이라 태그라인 원문을 그대로 두고,
          // 홈은 매일 보는 인사라 그날 그 시간에 할 법한 고민을 건넨다.
          <Text className="pb-3 text-[17px] leading-6 text-ink-muted">
            {profile?.nickname ? `${profile.nickname}님,\n` : ''}
            {greetingLead()},{' '}
            {/* 로고와 같은 규칙 — 가운데 「정」만 코랄, 나머지는 먹색.
                로고색(brand-500)은 이 크기에서 대비 3.06:1 로 AA 미달이라 brand-600 을 쓴다.
                (로고는 20px 굵은 글씨라 "큰 글씨" 예외 3:1 을 받는다) */}
            <Text className="font-semibold text-ink">
              다<Text className="text-brand-600">정</Text>해요
            </Text>
          </Text>
        }
        ListEmptyComponent={
          firstLoad ? (
            <Loading />
          ) : (
            <EmptyState
              emoji="👋"
              title="아직 그룹이 없어요"
              description={'친구들과 만날 그룹을 만들거나,\n받은 초대코드로 들어가 보세요.'}
            />
          )
        }
        renderItem={({ item }) => (
          <GroupCard
            group={item}
            onPress={() => router.push({ pathname: '/group/[id]', params: { id: item.id } })}
          />
        )}
      />

      <View className="absolute bottom-6 left-5 right-5 flex-row gap-2">
        <Button
          label="그룹 만들기"
          className="flex-1"
          size="lg"
          onPress={() => router.push('/create-group')}
          icon={<Ionicons name="add" size={18} color="#FFFFFF" />}
        />
        <Button
          label="참여하기"
          variant="secondary"
          size="lg"
          className="flex-1"
          onPress={() => router.push('/join')}
        />
      </View>
    </Screen>
  );
}

function GroupCard({ group, onPress }: { group: GroupSummary; onPress: () => void }) {
  return (
    <Card onPress={onPress}>
      <View className="flex-row items-center gap-3">
        <View className="h-11 w-11 items-center justify-center rounded-2xl bg-brand-100">
          <Text className="text-lg">{group.name.trim().charAt(0) || '🍀'}</Text>
        </View>

        <View className="flex-1 gap-0.5">
          <View className="flex-row items-center gap-1.5">
            <Text className="text-base font-semibold text-ink" numberOfLines={1}>
              {group.name}
            </Text>
            {group.role === 'owner' ? (
              <Ionicons name="star" size={13} color="#F4603C" />
            ) : null}
          </View>
          <Text className="text-xs text-ink-subtle" numberOfLines={1}>
            {group.description?.trim() || `초대코드 ${group.invite_code}`}
          </Text>
        </View>

        <Ionicons name="chevron-forward" size={18} color="#898F9A" />
      </View>
    </Card>
  );
}
