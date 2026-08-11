import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { Avatar, Badge, Button, Card, EmptyState, Loading, Screen } from '@/components/ui';
import { useRealtimePlan } from '@/hooks/useRealtimePlan';
import { formatDateTime, formatTimeLeft, isClosingSoon } from '@/lib/format';
import { useAuthStore } from '@/stores/authStore';
import { useGroupStore } from '@/stores/groupStore';
import { usePlanStore, type PlanOptionWithStats } from '@/stores/planStore';
import type { DecisionPlan, VoteValue } from '@/types/database';

/** 남은 시간 문구를 살아 있게 하는 간격 */
const TICK_MS = 30_000;

export default function PlanDetailScreen() {
  const router = useRouter();
  const { id: groupId, planId } = useLocalSearchParams<{ id: string; planId: string }>();

  useRealtimePlan(planId);

  const detail = usePlanStore((state) => state.detailByPlan[planId]);
  const loading = usePlanStore((state) => state.loadingPlanIds.includes(planId));
  const vote = usePlanStore((state) => state.vote);
  const removeOption = usePlanStore((state) => state.removeOption);

  const myId = useAuthStore((state) => state.session?.user.id);
  const group = useGroupStore((state) => state.getGroup(groupId));
  const members = useGroupStore((state) => state.membersByGroup[groupId]);
  const fetchMembers = useGroupStore((state) => state.fetchMembers);

  const [, forceTick] = useState(0);

  useEffect(() => {
    if (!members) void fetchMembers(groupId).catch(() => undefined);
  }, [members, groupId, fetchMembers]);

  // 마감 카운트다운이 멈춰 보이지 않게 주기적으로 다시 그린다.
  useEffect(() => {
    const timer = setInterval(() => forceTick((n) => n + 1), TICK_MS);
    return () => clearInterval(timer);
  }, []);

  const handleVote = useCallback(
    async (optionId: string, value: VoteValue) => {
      try {
        await vote(planId, optionId, value);
      } catch (caught) {
        Alert.alert('앗', caught instanceof Error ? caught.message : '투표하지 못했어요');
      }
    },
    [planId, vote],
  );

  const handleDelete = useCallback(
    (optionId: string) => {
      Alert.alert('이 후보를 지울까요?', '받은 표도 같이 사라져요.', [
        { text: '취소', style: 'cancel' },
        {
          text: '지우기',
          style: 'destructive',
          onPress: async () => {
            try {
              await removeOption(planId, optionId);
            } catch (caught) {
              Alert.alert('앗', caught instanceof Error ? caught.message : '지우지 못했어요');
            }
          },
        },
      ]);
    },
    [planId, removeOption],
  );

  if (!detail) {
    return (
      <Screen>
        <Stack.Screen options={{ title: '' }} />
        <Loading />
      </Screen>
    );
  }

  const { plan, options } = detail;
  const isOpen = plan.status === 'open';
  const winner = options.find((option) => option.id === plan.confirmed_option_id) ?? null;

  return (
    <Screen edges={['left', 'right']}>
      <Stack.Screen options={{ title: plan.title }} />

      <ScrollView contentContainerClassName="gap-3 pb-28 pt-2" showsVerticalScrollIndicator={false}>
        <StatusBanner plan={plan} winner={winner} />

        {plan.status === 'tie' ? (
          <TieBanner
            planId={planId}
            options={options}
            plan={plan}
            memberCount={members?.length ?? 0}
            isOwner={group?.role === 'owner'}
          />
        ) : null}

        {options.length === 0 ? (
          <EmptyState
            emoji="🍽️"
            title="아직 후보가 없어요"
            description={isOpen ? '먼저 하나 올려 볼까요?' : '후보 없이 마감됐어요.'}
          />
        ) : (
          options.map((option) => (
            <OptionCard
              key={option.id}
              option={option}
              interactive={isOpen}
              isWinner={option.id === plan.confirmed_option_id}
              canDelete={isOpen && option.created_by === myId}
              onVote={(value) => void handleVote(option.id, value)}
              onDelete={() => handleDelete(option.id)}
            />
          ))
        )}

        {loading ? <Text className="py-2 text-center text-xs text-ink-subtle">갱신 중…</Text> : null}
      </ScrollView>

      {isOpen ? (
        <View className="absolute bottom-6 left-5 right-5">
          <Button
            label="후보 올리기"
            size="lg"
            icon={<Ionicons name="add" size={18} color="#FFFFFF" />}
            onPress={() =>
              router.push({
                pathname: '/group/[id]/plan/[planId]/add-option',
                params: { id: groupId, planId },
              })
            }
          />
        </View>
      ) : null}
    </Screen>
  );
}

function StatusBanner({
  plan,
  winner,
}: {
  plan: DecisionPlan;
  winner: PlanOptionWithStats | null;
}) {
  if (plan.status === 'open') {
    const urgent = isClosingSoon(plan.closes_at);
    return (
      <View
        className={`flex-row items-center gap-2 rounded-2xl px-4 py-3 ${
          urgent ? 'bg-brand-100' : 'bg-surface'
        } border ${urgent ? 'border-brand-200' : 'border-surface-border'}`}
      >
        <Ionicons name="time-outline" size={18} color={urgent ? '#DF4522' : '#6B7280'} />
        <Text
          className={`flex-1 text-sm font-semibold ${urgent ? 'text-brand-700' : 'text-ink-muted'}`}
        >
          마감까지 {formatTimeLeft(plan.closes_at)}
        </Text>
        {plan.meet_at ? (
          <Text className="text-xs text-ink-subtle">{formatDateTime(plan.meet_at)} 만나요</Text>
        ) : null}
      </View>
    );
  }

  if (plan.status === 'resolved') {
    return (
      <Card highlighted>
        <View className="gap-1">
          <Badge label="다 정해졌어요 🎉" tone="accent" />
          <Text className="mt-1 text-xl font-bold text-ink">{winner?.title ?? '확정됨'}</Text>
          {winner?.road_address || winner?.address ? (
            <Text className="text-sm text-ink-muted">
              {winner.road_address ?? winner.address}
            </Text>
          ) : null}
          {plan.meet_at ? (
            <Text className="mt-1 text-sm text-ink-muted">
              {formatDateTime(plan.meet_at)}에 만나요
            </Text>
          ) : null}
        </View>
      </Card>
    );
  }

  if (plan.status === 'no_winner') {
    return (
      <Card>
        <View className="gap-1">
          <Badge label="못 정했어요" tone="neutral" />
          <Text className="mt-1 text-sm leading-5 text-ink-muted">
            고를 후보가 없어서 이번엔 넘어갔어요. 새로 하나 만들어 볼까요?
          </Text>
        </View>
      </Card>
    );
  }

  return (
    <Card>
      <Text className="text-sm text-ink-muted">취소된 투표예요.</Text>
    </Card>
  );
}

/** 동점이라 멈춘 투표 — 방장이 고르면 확정된다. */
function TieBanner({
  planId,
  plan,
  options,
  memberCount,
  isOwner,
}: {
  planId: string;
  plan: DecisionPlan;
  options: PlanOptionWithStats[];
  memberCount: number;
  isOwner: boolean;
}) {
  const resolveTie = usePlanStore((state) => state.resolveTie);
  const [picking, setPicking] = useState<string | null>(null);

  const tied = useMemo(
    () => getTiedOptions(plan, options, memberCount),
    [plan, options, memberCount],
  );

  const handlePick = (option: PlanOptionWithStats) => {
    Alert.alert(`"${option.title}" 로 정할까요?`, '고르면 바로 확정되고 모두에게 알려 드려요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '이걸로 정하기',
        onPress: async () => {
          setPicking(option.id);
          try {
            await resolveTie(planId, option.id);
          } catch (caught) {
            Alert.alert('앗', caught instanceof Error ? caught.message : '고르지 못했어요');
          } finally {
            setPicking(null);
          }
        },
      },
    ]);
  };

  return (
    <Card>
      <View className="gap-3">
        <View className="gap-1">
          <Badge label="동점이에요 ⚖️" tone="warning" />
          <Text className="mt-1 text-sm leading-5 text-ink-muted">
            {tied.length}개 후보가 같은 표를 받았어요.{' '}
            {isOwner ? '방장님이 하나 골라 주세요.' : '방장님이 고르면 확정돼요.'}
          </Text>
        </View>

        {isOwner
          ? tied.map((option) => (
              <Button
                key={option.id}
                label={option.title}
                variant="secondary"
                loading={picking === option.id}
                disabled={picking !== null && picking !== option.id}
                onPress={() => handlePick(option)}
              />
            ))
          : null}
      </View>
    </Card>
  );
}

function OptionCard({
  option,
  interactive,
  isWinner,
  canDelete,
  onVote,
  onDelete,
}: {
  option: PlanOptionWithStats;
  interactive: boolean;
  isWinner: boolean;
  canDelete: boolean;
  onVote: (value: VoteValue) => void;
  onDelete: () => void;
}) {
  return (
    <Card highlighted={isWinner}>
      <View className="gap-3">
        <View className="flex-row items-start gap-2">
          <View className="flex-1 gap-1">
            <Text className="text-base font-semibold text-ink">{option.title}</Text>

            {option.road_address || option.address ? (
              <Text className="text-xs text-ink-subtle" numberOfLines={1}>
                {option.road_address ?? option.address}
              </Text>
            ) : null}

            {option.starts_at ? (
              <Text className="text-xs text-ink-muted">{formatDateTime(option.starts_at)}</Text>
            ) : null}

            {option.memo ? (
              <Text className="mt-0.5 text-sm leading-5 text-ink-muted">{option.memo}</Text>
            ) : null}

            <View className="mt-1 flex-row items-center gap-1.5">
              <Avatar nickname={option.creator?.nickname} uri={option.creator?.avatar_url} size="sm" />
              <Text className="text-xs text-ink-subtle">
                {option.creator?.nickname ?? '누군가'}님이 올림
              </Text>
            </View>
          </View>

          {canDelete ? (
            <Pressable onPress={onDelete} hitSlop={10} accessibilityLabel="후보 지우기">
              <Ionicons name="trash-outline" size={16} color="#9CA3AF" />
            </Pressable>
          ) : null}
        </View>

        <View className="flex-row gap-2">
          <VoteButton
            kind="like"
            count={option.likes}
            active={option.myVote === 1}
            disabled={!interactive}
            onPress={() => onVote(1)}
          />
          <VoteButton
            kind="dislike"
            count={option.dislikes}
            active={option.myVote === -1}
            disabled={!interactive}
            onPress={() => onVote(-1)}
          />
        </View>
      </View>
    </Card>
  );
}

function VoteButton({
  kind,
  count,
  active,
  disabled,
  onPress,
}: {
  kind: 'like' | 'dislike';
  count: number;
  active: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const isLike = kind === 'like';
  const activeClasses = isLike
    ? 'border-accent-500 bg-accent-100'
    : 'border-brand-300 bg-brand-50';
  const activeText = isLike ? 'text-accent-700' : 'text-brand-700';

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={isLike ? '좋아요' : '싫어요'}
      accessibilityState={{ selected: active, disabled }}
      className={`h-10 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border ${
        active ? activeClasses : 'border-surface-border bg-surface'
      } ${disabled ? 'opacity-50' : 'active:opacity-70'}`}
    >
      <Ionicons
        name={isLike ? 'thumbs-up' : 'thumbs-down'}
        size={15}
        color={active ? (isLike ? '#12876F' : '#B9351A') : '#9CA3AF'}
      />
      <Text className={`text-sm font-semibold ${active ? activeText : 'text-ink-subtle'}`}>
        {count}
      </Text>
    </Pressable>
  );
}

/**
 * 동점 1위 후보들. DB 의 resolve_plan() 과 같은 기준으로 계산한다.
 * (규칙별 최소 좋아요 수를 넘긴 후보 중 최고 점수)
 */
function getTiedOptions(
  plan: DecisionPlan,
  options: PlanOptionWithStats[],
  memberCount: number,
): PlanOptionWithStats[] {
  const threshold =
    plan.resolution_rule === 'majority'
      ? Math.floor(memberCount / 2) + 1
      : plan.resolution_rule === 'unanimous'
        ? memberCount
        : 1;

  const eligible = options.filter((option) => option.likes >= threshold);
  if (eligible.length === 0) return [];

  const maxScore = Math.max(...eligible.map((option) => option.score));
  return eligible.filter((option) => option.score === maxScore);
}
