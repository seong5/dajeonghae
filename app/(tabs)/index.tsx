import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { NoPlans } from '@/components/NoPlans';
import { Button, EmptyState, Loading } from '@/components/ui';
import { dayKey } from '@/features/calendar/MonthGrid';
import { GroupRow, HomeHeader, NoUpcoming, TaskList, UpcomingCard, toTasks } from '@/features/home';
import { toDate } from '@/lib/format';
import { useEventStore } from '@/stores/eventStore';
import { useGroupStore } from '@/stores/groupStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { usePlanStore } from '@/stores/planStore';

// ============================================================
// 홈.
//
// 그룹 목록이 아니라 "지금 내 상황" 입니다 — 앱을 여는 흔한 이유가 "언제 어디였지?" 와
// "내가 눌러야 할 게 있나" 라서, 다가오는 약속과 할 일이 먼저 오고 그룹은 이동 수단으로
// 맨 아래에 한 줄씩 눕습니다.
//
// 세 조회가 각각 독립적으로 실패해도 나머지는 살아 있어야 합니다. 그래서 스토어 셋이
// 전부 실패를 삼키거나(upcoming·tasks) 화면이 구별해서 받습니다(groups).
// ============================================================

export default function HomeScreen() {
  const router = useRouter();

  const groups = useGroupStore((state) => state.groups);
  const loading = useGroupStore((state) => state.loading);
  const fetchGroups = useGroupStore((state) => state.fetchGroups);

  const upcoming = useEventStore((state) => state.upcoming);
  const fetchUpcoming = useEventStore((state) => state.fetchUpcoming);

  const openPlans = usePlanStore((state) => state.openPlans);
  const fetchMyTasks = usePlanStore((state) => state.fetchMyTasks);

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

  const loadAll = useCallback(async () => {
    await Promise.all([
      load(),
      fetchNotifications().catch(() => undefined),
      fetchUpcoming().catch(() => undefined),
      fetchMyTasks().catch(() => undefined),
    ]);
  }, [load, fetchNotifications, fetchUpcoming, fetchMyTasks]);

  useFocusEffect(
    useCallback(() => {
      void loadAll();
    }, [loadAll]),
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await loadAll();
    } finally {
      setRefreshing(false);
    }
  };

  // 무엇이 "내 할 일" 인지는 방장 여부까지 봐야 해서 순수 함수로 빼 뒀다.
  const tasks = useMemo(() => toTasks(openPlans, groups), [openPlans, groups]);

  const firstLoad = loading && groups.length === 0;

  return (
    <View className="flex-1 bg-surface-sunken">
      <HomeHeader />

      <ScrollView
        contentContainerClassName="gap-[22px] px-5 pb-4 pt-2"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor="#F4603C" />
        }
      >
        <View className="gap-3">
          <SectionTitle
            action={
              upcoming ? (
                <SectionLink label="전체 보기" onPress={() => router.push('/(tabs)/calendar')} />
              ) : null
            }
          >
            다가오는 약속
          </SectionTitle>

          {upcoming ? (
            <UpcomingCard
              event={upcoming}
              onPress={() =>
                router.push({
                  pathname: '/(tabs)/calendar',
                  // ISO 문자열을 자르면 UTC 날짜가 나온다 — 새벽 약속이 하루 앞으로 밀린다.
                  params: { date: dayKey(toDate(upcoming.starts_at)) },
                })
              }
            />
          ) : (
            <NoUpcoming />
          )}
        </View>

        <View className="gap-3">
          <SectionTitle count={tasks.length}>내가 할 일</SectionTitle>

          {tasks.length === 0 ? (
            <NoPlans description={'그룹에 들어가서 "어디서 만날까?"\n하나 올려 볼까요?'} />
          ) : (
            <TaskList
              tasks={tasks}
              onPress={(task) =>
                router.push({
                  pathname: '/group/[id]/plan/[planId]',
                  params: { id: task.groupId, planId: task.planId },
                })
              }
            />
          )}
        </View>

        <View className="gap-3">
          <SectionTitle muted={groups.length > 0 ? String(groups.length) : undefined}>
            내 그룹
          </SectionTitle>

          {firstLoad ? (
            <Loading />
          ) : loadFailed && groups.length === 0 ? (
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
          ) : groups.length === 0 ? (
            <EmptyState
              emoji="👋"
              title="아직 그룹이 없어요"
              description={'친구들과 만날 그룹을 만들거나,\n받은 초대코드로 들어가 보세요.'}
            />
          ) : (
            <View className="gap-2">
              {groups.map((group) => (
                <GroupRow
                  key={group.id}
                  group={group}
                  onPress={() => router.push({ pathname: '/group/[id]', params: { id: group.id } })}
                />
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      {/* 떠 있던 버튼을 탭바 위 고정 자리로 내렸다 — 마지막 그룹 카드를 덮고 있었다. */}
      <View className="flex-row gap-2.5 px-5 pb-2 pt-3">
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
    </View>
  );
}

/** 섹션 이름 + (개수 알약 | 옅은 숫자 | 오른쪽 링크). 셋 다 선택이다. */
function SectionTitle({
  children,
  count,
  muted,
  action,
}: {
  children: string;
  count?: number;
  muted?: string;
  action?: React.ReactNode;
}) {
  return (
    <View className="flex-row items-center gap-2">
      <Text className="text-sm font-bold text-ink" accessibilityRole="header">
        {children}
      </Text>

      {count ? (
        <View className="rounded-full bg-brand-500 px-2 py-0.5">
          <Text className="text-[11px] font-bold text-white">{count}</Text>
        </View>
      ) : null}

      {muted ? <Text className="text-sm text-ink-subtle">{muted}</Text> : null}

      {action ? (
        <>
          <View className="flex-1" />
          {action}
        </>
      ) : null}
    </View>
  );
}

function SectionLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={12} accessibilityRole="button">
      <Text className="text-[13px] text-ink-muted">{label}</Text>
    </Pressable>
  );
}
