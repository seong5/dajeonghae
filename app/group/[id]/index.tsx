import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Share, Text, View } from 'react-native';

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
  const rotateInviteCode = useGroupStore((state) => state.rotateInviteCode);

  const plans = usePlanStore((state) => state.plansByGroup[groupId]);
  const fetchPlans = usePlanStore((state) => state.fetchPlans);

  const [rotating, setRotating] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void fetchPlans(groupId).catch(() => undefined);
      void fetchMembers(groupId).catch(() => undefined);
    }, [groupId, fetchPlans, fetchMembers]),
  );

  const { open, closed } = useMemo(() => splitPlans(plans ?? []), [plans]);

  const handleShare = async () => {
    if (!group) return;
    await Share.share({
      message:
        `${group.name} 에 초대할게요!\n` +
        `초대코드: ${group.invite_code}\n` +
        `dajeonghae://join?code=${group.invite_code}`,
    });
  };

  const handleRotate = () => {
    Alert.alert('초대코드를 새로 만들까요?', '지금 코드는 더 이상 쓸 수 없게 돼요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '새로 만들기',
        onPress: async () => {
          setRotating(true);
          try {
            await rotateInviteCode(groupId);
          } catch (caught) {
            Alert.alert('앗', caught instanceof Error ? caught.message : '실패했어요');
          } finally {
            setRotating(false);
          }
        },
      },
    ]);
  };

  return (
    // 하단 플로팅 버튼이 홈 인디케이터를 침범하지 않게 bottom 을 넣는다.
    <Screen edges={['left', 'right', 'bottom']}>
      <Stack.Screen
        options={{
          title: group?.name ?? '',
          // 그룹 나가기·삭제·멤버 관리는 전부 설정 화면으로 옮겼다.
          headerRight: () => (
            <Pressable
              onPress={() =>
                router.push({ pathname: '/group/[id]/settings', params: { id: groupId } })
              }
              hitSlop={12}
              accessibilityLabel="그룹 설정"
            >
              <Ionicons name="settings-outline" size={21} color="#6B7280" />
            </Pressable>
          ),
        }}
      />

      <ScrollView contentContainerClassName="gap-4 pb-28 pt-2" showsVerticalScrollIndicator={false}>
        {group ? (
          <Card>
            <View className="gap-3">
              <View className="flex-row items-center justify-between">
                <Text className="text-sm font-semibold text-ink-muted">초대코드</Text>
                {group.role === 'owner' ? (
                  <Pressable onPress={handleRotate} disabled={rotating} hitSlop={8}>
                    <Text className="text-xs font-semibold text-brand-600">
                      {rotating ? '만드는 중…' : '새로 만들기'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <Text className="text-3xl font-bold tracking-[6px] text-ink">
                {group.invite_code}
              </Text>

              <Button
                label="초대 링크 공유하기"
                variant="secondary"
                onPress={() => void handleShare()}
                icon={<Ionicons name="share-outline" size={16} color="#B9351A" />}
              />
            </View>
          </Card>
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
              <PlanCard
                key={plan.id}
                plan={plan}
                onPress={() =>
                  router.push({
                    pathname: '/group/[id]/plan/[planId]',
                    params: { id: groupId, planId: plan.id },
                  })
                }
              />
            ))
          )}
        </View>

        {closed.length > 0 ? (
          <View className="gap-2">
            <Text className="text-sm font-bold text-ink-muted">지난 것들</Text>
            {closed.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                onPress={() =>
                  router.push({
                    pathname: '/group/[id]/plan/[planId]',
                    params: { id: groupId, planId: plan.id },
                  })
                }
              />
            ))}
          </View>
        ) : null}

      </ScrollView>

      <View className="absolute bottom-6 left-5 right-5">
        <Button
          label="정하기 만들기"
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
  // tie 는 아직 안 끝난 상태다. 방장이 골라야 하므로 위에 남겨 둔다.
  const open = plans.filter((plan) => plan.status === 'open' || plan.status === 'tie');
  const closed = plans.filter((plan) => plan.status !== 'open' && plan.status !== 'tie');
  return { open, closed };
}
