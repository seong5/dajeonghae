import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Avatar, Button, Card, EmptyState, PlanStatusBadge, Screen } from '@/components/ui';
import { formatDateTime, formatTimeLeft, isClosingSoon } from '@/lib/format';
import { useGroupStore } from '@/stores/groupStore';
import { usePlanStore } from '@/stores/planStore';
import type { DecisionPlan } from '@/types/database';

export default function GroupHomeScreen() {
  const router = useRouter();
  const { id: groupId } = useLocalSearchParams<{ id: string }>();

  const group = useGroupStore((state) => state.getGroup(groupId));
  const members = useGroupStore((state) => state.membersByGroup[groupId]);
  const fetchMembers = useGroupStore((state) => state.fetchMembers);

  const plans = usePlanStore((state) => state.plansByGroup[groupId]);
  const fetchPlans = usePlanStore((state) => state.fetchPlans);

  useFocusEffect(
    useCallback(() => {
      void fetchPlans(groupId).catch(() => undefined);
      void fetchMembers(groupId).catch(() => undefined);
    }, [groupId, fetchPlans, fetchMembers]),
  );

  const { open, resolved, closed } = useMemo(() => splitPlans(plans ?? []), [plans]);

  const openSettings = () =>
    router.push({ pathname: '/group/[id]/settings', params: { id: groupId } });

  const openPlan = (planId: string) =>
    router.push({ pathname: '/group/[id]/plan/[planId]', params: { id: groupId, planId } });

  return (
    // 하단 플로팅 버튼이 홈 인디케이터를 침범하지 않게 bottom 을 넣는다.
    <Screen edges={['left', 'right', 'bottom']}>
      <Stack.Screen
        options={{
          title: group?.name ?? '',
          // 그룹 나가기·삭제·멤버 관리는 전부 설정 화면으로 옮겼다.
          headerRight: () => (
            <Pressable onPress={openSettings} hitSlop={12} accessibilityLabel="그룹 설정">
              <Ionicons name="settings-outline" size={21} color="#6B7280" />
            </Pressable>
          ),
        }}
      />

      <ScrollView contentContainerClassName="gap-4 pb-28 pt-2" showsVerticalScrollIndicator={false}>
        {/*
          초대코드는 설정 화면에 있다 — 한두 번 쓰고 마는 정보가 매번 최상단을 차지하지 않게.
          다만 갓 만든 그룹은 초대 경로를 못 찾을 수 있어, 혼자일 때만 한 줄로 안내한다.
        */}
        {/* 확정된 건 끝난 게 아니라 앞으로 다가올 약속이다. 그룹에 들어와 가장 먼저 궁금한 것. */}
        {resolved.length > 0 ? (
          <View className="gap-2">
            <Text className="text-sm font-bold text-ink-muted">정해진 것</Text>
            {resolved.map((plan) => (
              <PlanCard key={plan.id} plan={plan} onPress={() => openPlan(plan.id)} />
            ))}
          </View>
        ) : null}

        {members && members.length === 1 ? (
          <Pressable
            onPress={openSettings}
            accessibilityRole="button"
            className="flex-row items-center gap-2.5 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3.5 active:opacity-70"
          >
            <Text className="text-base">👋</Text>
            <Text className="flex-1 text-sm font-semibold text-brand-800">
              아직 혼자예요 · 친구를 불러 볼까요?
            </Text>
            <Ionicons name="chevron-forward" size={16} color="#932E19" />
          </Pressable>
        ) : null}

        {members && members.length > 0 ? (
          <View className="gap-2">
            <Text className="text-sm font-bold text-ink-muted">멤버 {members.length}명</Text>
            <View className="flex-row flex-wrap gap-3">
              {members.map((member) => (
                <View key={member.user_id} className="items-center gap-1" style={{ width: 56 }}>
                  <View>
                    <Avatar
                      nickname={member.profile?.nickname}
                      uri={member.profile?.avatar_url}
                    />
                    {member.role === 'owner' ? (
                      <View className="absolute -right-0.5 -top-0.5 rounded-full bg-surface p-0.5">
                        <Ionicons name="star" size={11} color="#F4603C" />
                      </View>
                    ) : null}
                  </View>
                  <Text className="text-xs text-ink-muted" numberOfLines={1}>
                    {member.profile?.nickname ?? '친구'}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        <View className="gap-2">
          <Text className="text-sm font-bold text-ink-muted">정하는 중</Text>
          {open.length === 0 ? (
            <EmptyState
              emoji="🤔"
              title="지금 정하는 건 없어요"
              description={'"어디서 만날까?", "뭐 먹을까?"\n하나 올려 볼까요?'}
            />
          ) : (
            open.map((plan) => (
              <PlanCard key={plan.id} plan={plan} onPress={() => openPlan(plan.id)} />
            ))
          )}
        </View>

        {closed.length > 0 ? (
          <View className="gap-2">
            <Text className="text-sm font-bold text-ink-muted">지난 것들</Text>
            {closed.map((plan) => (
              <PlanCard key={plan.id} plan={plan} onPress={() => openPlan(plan.id)} />
            ))}
          </View>
        ) : null}
      </ScrollView>

      <View className="absolute bottom-6 left-5 right-5">
        <Button
          label="새로 정하기"
          size="lg"
          onPress={() =>
            router.push({ pathname: '/group/[id]/new-plan', params: { id: groupId } })
          }
          icon={<Ionicons name="add" size={18} color="#FFFFFF" />}
        />
      </View>
    </Screen>
  );
}

function PlanCard({ plan, onPress }: { plan: DecisionPlan; onPress: () => void }) {
  const urgent = plan.status === 'open' && isClosingSoon(plan.closes_at);

  return (
    <Card onPress={onPress} highlighted={plan.status === 'resolved'}>
      <View className="gap-2">
        <View className="flex-row items-start gap-2">
          <Text className="flex-1 text-base font-semibold text-ink" numberOfLines={2}>
            {plan.title}
          </Text>
          <PlanStatusBadge status={plan.status} />
        </View>

        <Text className={`text-xs ${urgent ? 'font-semibold text-brand-600' : 'text-ink-subtle'}`}>
          {plan.status === 'open'
            ? `마감까지 ${formatTimeLeft(plan.closes_at)}`
            : `${formatDateTime(plan.closes_at)} 마감`}
        </Text>
      </View>
    </Card>
  );
}

function splitPlans(plans: DecisionPlan[]) {
  // tie 는 아직 안 끝난 상태다. 방장이 골라야 하므로 "정하는 중" 에 남겨 둔다.
  // resolved 를 따로 세우는 이유: 확정은 결과가 있는 것이고 no_winner·cancelled 는 아무 일도
  // 일어나지 않은 것이다. 한 통에 넣으면 다가올 약속이 취소된 것들 사이에 묻힌다.
  return {
    open: plans.filter((plan) => plan.status === 'open' || plan.status === 'tie'),
    resolved: plans.filter((plan) => plan.status === 'resolved'),
    closed: plans.filter((plan) => plan.status === 'no_winner' || plan.status === 'cancelled'),
  };
}
