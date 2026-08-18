import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Avatar, Button, Card, EmptyState, PlanStatusBadge, Screen } from '@/components/ui';
import { formatDateTime, formatTimeLeft, isClosingSoon } from '@/lib/format';
import { useGroupStore } from '@/stores/groupStore';
import { usePlanStore, type PlanSummary } from '@/stores/planStore';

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
            <Text className="text-sm font-bold text-ink-muted" accessibilityRole="header">곧 만나요</Text>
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
            <Text className="text-sm font-bold text-ink-muted" accessibilityRole="header">멤버 {members.length}명</Text>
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
          <Text className="text-sm font-bold text-ink-muted" accessibilityRole="header">고르는 중</Text>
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
            <Text className="text-sm font-bold text-ink-muted" accessibilityRole="header">지난 것들</Text>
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

function PlanCard({ plan, onPress }: { plan: PlanSummary; onPress: () => void }) {
  if (plan.status === 'resolved') return <ResolvedCard plan={plan} onPress={onPress} />;

  const urgent = plan.status === 'open' && isClosingSoon(plan.closes_at);

  return (
    <Card onPress={onPress}>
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

/**
 * 확정된 정하기는 목록 항목이 아니라 약속 카드로 읽힌다 — 언제 · 어디서 · 어느 주소.
 * 제목("15일 저녁")은 답을 얻으려고 던진 질문이라 답이 나온 뒤에는 머리를 차지하지 않는다.
 */
function ResolvedCard({ plan, onPress }: { plan: PlanSummary; onPress: () => void }) {
  // confirm_plan_option 과 같은 규칙 — datetime 은 meet_at 이 늘 비어 있고
  // 이긴 후보의 starts_at 이 약속 시각이다.
  const meetAt =
    plan.kind === 'datetime' ? (plan.confirmed?.starts_at ?? plan.meet_at) : plan.meet_at;

  // datetime 은 후보 제목이 곧 날짜 문자열이라 머리와 겹친다. 그때는 플랜 제목을 쓴다.
  const what =
    plan.kind === 'datetime'
      ? plan.title
      : (plan.confirmed?.place_name ?? plan.confirmed?.title ?? plan.title);

  const address = plan.confirmed?.road_address ?? plan.confirmed?.address ?? null;

  // 머리가 비면 무엇에 관한 카드인지 알 수 없으므로 시각이 없을 땐 제목이 올라온다.
  const headline = meetAt ? formatDateTime(meetAt) : plan.title;

  return (
    <Card onPress={onPress} highlighted>
      <View className="gap-1.5">
        <View className="flex-row items-start gap-2">
          <Text className="flex-1 text-[15px] font-bold text-accent-700" numberOfLines={1}>
            {headline}
          </Text>
          <PlanStatusBadge status={plan.status} />
        </View>

        {/* 제목이 머리로 올라간 경우 같은 말을 두 번 쓰지 않는다. */}
        {what !== headline ? (
          <Text className="text-base font-semibold text-ink" numberOfLines={1}>
            {what}
          </Text>
        ) : null}

        {address ? (
          <Text className="text-xs text-ink-subtle" numberOfLines={1}>
            {address}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

function splitPlans(plans: PlanSummary[]) {
  // tie 는 아직 안 끝난 상태다. 방장이 골라야 하므로 "고르는 중" 에 남겨 둔다.
  // 머리글이 "투표 중" 이 아니라 "고르는 중" 인 이유이기도 하다 — 동점은 표를 누르는
  // 단계가 아니라 방장이 고르는 단계다.
  // resolved 를 따로 세우는 이유: 확정은 결과가 있는 것이고 no_winner·cancelled 는 아무 일도
  // 일어나지 않은 것이다. 한 통에 넣으면 다가올 약속이 취소된 것들 사이에 묻힌다.
  return {
    open: plans.filter((plan) => plan.status === 'open' || plan.status === 'tie'),
    resolved: plans.filter((plan) => plan.status === 'resolved'),
    closed: plans.filter((plan) => plan.status === 'no_winner' || plan.status === 'cancelled'),
  };
}
