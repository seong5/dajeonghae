import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { PixelRatio, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { NoPlans } from '@/components/NoPlans';
import { Button, EmptyState, Loading } from '@/components/ui';
import { planOfEvent } from '@/features/calendar/eventTarget';
import { dayKey } from '@/features/calendar/MonthGrid';
import {
  GroupRow,
  GroupTile,
  HomeHeader,
  NoUpcoming,
  TaskHero,
  TaskList,
  UpcomingCard,
  UpcomingRow,
  toTasks,
  type HomeTask,
} from '@/features/home';
import { toDate } from '@/lib/format';
import type { UpcomingEvent } from '@/stores/eventStore';
import { useEventStore } from '@/stores/eventStore';
import type { GroupSummary } from '@/stores/groupStore';
import { useGroupStore } from '@/stores/groupStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { usePlanStore } from '@/stores/planStore';

// ============================================================
// 홈.
//
// 그룹 목록이 아니라 "지금 내 상황" 입니다. 맨 위는 **내가 눌러야 할 것** 이고, 그중 가장
// 급한 하나만 카드로 키웁니다 — 이 서비스가 없애려는 것이 "아무도 안 정해서 흐지부지"
// 이므로, 약속 확인보다 결정을 먼저 재촉하는 쪽이 맞습니다. 약속이 그다음, 그룹은 이동
// 수단이라 맨 아래입니다.
//
// 셋 다 한 화면에 들어와야 해서 상한이 있습니다 — 할 일 3 · 약속 2 · 그룹 3.
//
// 세 조회가 각각 독립적으로 실패해도 나머지는 살아 있어야 합니다. 그래서 스토어 셋이
// 전부 실패를 삼키거나(upcoming·tasks) 화면이 구별해서 받습니다(groups).
// ============================================================

/** 히어로 한 장 + 한 줄 카드 둘. 넘치는 것은 섹션 제목의 개수로만 알린다. */
const TASK_LIMIT = 3;

/** 한 줄에 서는 그룹 타일 수. 넘으면 가로 스크롤로 눕는다. */
const GROUP_TILE_LIMIT = 3;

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

  // 타일은 10.5px 보조 글자를 쓴다. 기기 글꼴을 키운 사람에게는 먼저 깨지는 자리라,
  // 그때는 시안을 접고 예전 리스트로 되돌린다 — 읽히는 게 모양보다 먼저다.
  const tileFits = PixelRatio.getFontScale() < 1.3;

  const openGroup = (groupId: string) =>
    router.push({ pathname: '/group/[id]', params: { id: groupId } });

  const openTask = (task: HomeTask) =>
    router.push({
      pathname: '/group/[id]/plan/[planId]',
      params: { id: task.groupId, planId: task.planId },
    });

  // 확정된 약속은 "무엇으로 정해졌나" 가 궁금해서 누른다. 캘린더로 보내면 여기 카드와
  // 같은 한 줄을 다시 보여 줄 뿐이라 거기서 또 한 번 눌러야 한다. 갈 곳이 있으면 곧장
  // 확정 화면으로 보낸다 (캘린더의 일정 카드가 이미 쓰던 규칙과 같다).
  const openEvent = (event: UpcomingEvent) => {
    const target = planOfEvent(event);

    if (target) {
      router.push({
        pathname: '/group/[id]/plan/[planId]',
        params: { id: target.groupId, planId: target.planId },
      });
      return;
    }

    // 직접 등록한 일정은 아직 상세가 없다. 그 날짜의 캘린더가 가장 가까운 답이다.
    router.push({
      pathname: '/(tabs)/calendar',
      // ISO 문자열을 자르면 UTC 날짜가 나온다 — 새벽 약속이 하루 앞으로 밀린다.
      params: { date: dayKey(toDate(event.starts_at)) },
    });
  };

  /** 어디로 가는지는 눈으로는 보이지 않는다. 화면 낭독기에는 말해 준다. */
  const eventHint = (event: UpcomingEvent) =>
    planOfEvent(event) ? '정해진 내용을 봅니다' : '캘린더에서 봅니다';

  return (
    <View className="flex-1 bg-surface-sunken">
      <HomeHeader />

      <ScrollView
        contentContainerClassName="gap-4 px-5 pb-2 pt-4"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor="#F4603C" />
        }
      >
        <View className="gap-[9px]">
          <SectionTitle count={tasks.length}>지금 정할 것</SectionTitle>

          {tasks.length === 0 ? (
            <NoPlans description={'그룹에 들어가서 "어디서 만날까?"\n하나 올려 볼까요?'} />
          ) : (
            <>
              {/* 맨 앞 하나만 카드로 키운다. 마감이 가까운 순으로 와 있어 늘 가장 급한 것이다. */}
              <TaskHero task={tasks[0]} onPress={() => openTask(tasks[0])} />

              {tasks.length > 1 ? (
                <TaskList tasks={tasks.slice(1, TASK_LIMIT)} onPress={openTask} />
              ) : null}
            </>
          )}
        </View>

        <View className="gap-[9px]">
          <SectionTitle
            action={
              upcoming.length > 0 ? (
                <SectionLink label="전체 보기" onPress={() => router.push('/(tabs)/calendar')} />
              ) : null
            }
          >
            곧 만나요
          </SectionTitle>

          {upcoming.length === 0 ? (
            <NoUpcoming />
          ) : (
            <>
              <UpcomingCard
                event={upcoming[0]}
                hint={eventHint(upcoming[0])}
                onPress={() => openEvent(upcoming[0])}
              />

              {/* 둘째부터는 한 줄로 눕는다 — 큰 카드가 둘이면 "다음 하나" 라는 뜻이 흐려진다. */}
              {upcoming[1] ? (
                <UpcomingRow
                  event={upcoming[1]}
                  hint={eventHint(upcoming[1])}
                  onPress={() => openEvent(upcoming[1])}
                />
              ) : null}
            </>
          )}
        </View>

        <View className="gap-[9px]">
          <SectionTitle muted={groups.length > 0 ? String(groups.length) : undefined}>
            함께 만나요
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
            <GroupSection groups={groups} tiles={tileFits} onPress={openGroup} />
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

/**
 * 내 그룹을 어떤 모양으로 눕힐지.
 *
 * 셋까지는 한 줄에 나눠 서고, 넷부터는 가로로 스크롤합니다. 세로로 쌓지 않는 이유는
 * 홈이 한 화면이어야 하기 때문이고, 큰 글꼴에서만 그 원칙을 접고 리스트로 돌아갑니다.
 */
function GroupSection({
  groups,
  tiles,
  onPress,
}: {
  groups: GroupSummary[];
  tiles: boolean;
  onPress: (groupId: string) => void;
}) {
  if (!tiles) {
    return (
      <View className="gap-2">
        {groups.map((group) => (
          <GroupRow key={group.id} group={group} onPress={() => onPress(group.id)} />
        ))}
      </View>
    );
  }

  if (groups.length > GROUP_TILE_LIMIT) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-[9px]"
      >
        {groups.map((group) => (
          <View key={group.id} className="w-[104px]">
            <GroupTile group={group} onPress={() => onPress(group.id)} />
          </View>
        ))}
      </ScrollView>
    );
  }

  return (
    <View className="flex-row gap-[9px]">
      {groups.map((group) => (
        <View key={group.id} className="flex-1">
          <GroupTile group={group} onPress={() => onPress(group.id)} />
        </View>
      ))}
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
