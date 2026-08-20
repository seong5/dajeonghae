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
  // 스토어는 실패하면 던지고 목록은 그대로 둔다. 그래서 "아직 없다" 와 "못 불러왔다" 가
  // 화면에서 똑같아 보인다 — 후자는 「그룹 만들기」를 권할 자리가 아니므로 구별한다.
  const [loadFailed, setLoadFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      await fetchGroups();
      setLoadFailed(false);
    } catch {
      // 원인은 스토어가 이미 console.warn 으로 남겼다. 여기서는 화면만 바꾼다.
      setLoadFailed(true);
    }
  }, [fetchGroups]);

  // 그룹을 만들거나 참여한 뒤 돌아오면 다시 읽는다.
  // 헤더의 알림 배지도 이 화면에 올 때 같이 맞춘다.
  useFocusEffect(
    useCallback(() => {
      void load();
      void fetchNotifications().catch(() => undefined);
    }, [load, fetchNotifications]),
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      // load 가 이미 삼키므로 여기서 또 잡을 필요는 없다.
      await load();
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
        }
        ListEmptyComponent={
          firstLoad ? (
            <Loading />
          ) : loadFailed ? (
            // 목록이 이미 차 있으면 ListEmptyComponent 자체가 안 그려진다 —
            // 새로고침이 실패해도 읽어 둔 그룹은 그대로 남는다.
            <EmptyState
              emoji="🌧️"
              title="그룹을 불러오지 못했어요"
              description={'잠깐 연결이 흔들렸나 봐요.\n조금 뒤에 다시 시도해 주세요.'}
              action={
                <Button
                  label="다시 시도"
                  variant="secondary"
                  loading={loading}
                  onPress={() => void load()}
                />
              }
            />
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
