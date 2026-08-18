import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Share, Text, View } from 'react-native';

import {
  ActionSheet,
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Loading,
  Screen,
  type ActionSheetItem,
} from '@/components/ui';
import { useRealtimePlan } from '@/hooks/useRealtimePlan';
import { formatDateTime, formatTimeLeftSentence, isClosingSoon } from '@/lib/format';
import { useAuthStore } from '@/stores/authStore';
import { useGroupStore } from '@/stores/groupStore';
import { usePlanStore, type PlanOptionWithStats } from '@/stores/planStore';
import type { DecisionPlan, VoteValue } from '@/types/database';

/** 남은 시간 문구를 살아 있게 하는 간격 */
const TICK_MS = 30_000;

/** 동점이 아닐 때 매 렌더마다 새 Set 을 만들지 않으려고 */
const EMPTY_IDS: ReadonlySet<string> = new Set();

export default function PlanDetailScreen() {
  const router = useRouter();
  const { id: groupId, planId } = useLocalSearchParams<{ id: string; planId: string }>();

  useRealtimePlan(planId);

  const detail = usePlanStore((state) => state.detailByPlan[planId]);
  const loading = usePlanStore((state) => state.loadingPlanIds.includes(planId));
  const vote = usePlanStore((state) => state.vote);
  const removeOption = usePlanStore((state) => state.removeOption);
  const resolveTie = usePlanStore((state) => state.resolveTie);
  const cancelPlan = usePlanStore((state) => state.cancelPlan);
  const deletePlan = usePlanStore((state) => state.deletePlan);
  const fetchPlanDetail = usePlanStore((state) => state.fetchPlanDetail);

  const myId = useAuthStore((state) => state.session?.user.id);
  const group = useGroupStore((state) => state.getGroup(groupId));
  const members = useGroupStore((state) => state.membersByGroup[groupId]);
  const fetchMembers = useGroupStore((state) => state.fetchMembers);

  const [, forceTick] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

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
    (optionId: string, orphaned = false) => {
      Alert.alert(
        '이 후보를 지울까요?',
        orphaned
          ? '올린 분이 탈퇴해서 주인이 없는 후보예요. 받은 표도 같이 사라져요.'
          : '받은 표도 같이 사라져요.',
        [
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
        ],
      );
    },
    [planId, removeOption],
  );

  const handlePick = useCallback(
    (option: PlanOptionWithStats) => {
      Alert.alert(`"${option.title}" 로 정할까요?`, '고르면 바로 확정되고 모두에게 알려 드려요.', [
        { text: '취소', style: 'cancel' },
        {
          text: '이걸로 정하기',
          onPress: async () => {
            setPicking(true);
            try {
              await resolveTie(planId, option.id);
            } catch (caught) {
              Alert.alert('앗', caught instanceof Error ? caught.message : '고르지 못했어요');
            } finally {
              setPicking(false);
            }
          },
        },
      ]);
    },
    [planId, resolveTie],
  );

  // 되돌릴 수 없는 동작이라 한 번 더 묻는다. 확인은 시트 안에서 끝나므로
  // (ActionSheetItem.confirm) 여기서는 동작만 한다.
  const handleCancelPlan = useCallback(async () => {
    try {
      await cancelPlan(planId, groupId);
      // cancelPlan 은 그룹의 목록만 다시 읽는다. 지금 보고 있는 화면의
      // plan.status 는 상세를 다시 읽어야 바뀐다.
      await fetchPlanDetail(planId);
    } catch (caught) {
      Alert.alert('앗', caught instanceof Error ? caught.message : '취소하지 못했어요');
    }
  }, [planId, groupId, cancelPlan, fetchPlanDetail]);

  // 후보·표·알림은 물론 확정된 캘린더 일정까지 cascade 로 함께 사라진다
  // (events.plan_id on delete cascade). 그래서 확인 문구를 상태별로 나눈다.
  const handleDeletePlan = useCallback(async () => {
    try {
      await deletePlan(planId, groupId);
      router.back();
    } catch (caught) {
      Alert.alert('앗', caught instanceof Error ? caught.message : '지우지 못했어요');
    }
  }, [planId, groupId, deletePlan, router]);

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
  const isOwner = group?.role === 'owner';
  const winner = options.find((option) => option.id === plan.confirmed_option_id) ?? null;

  // 동점일 때만 의미가 있다. 방장은 이 중에서만 고를 수 있고,
  // 멤버에게는 "공동 1위" 표시용으로 쓴다.
  const tiedIds =
    plan.status === 'tie'
      ? new Set(getTiedOptions(plan, options, members?.length ?? 0).map((option) => option.id))
      : EMPTY_IDS;

  const pickMode = plan.status === 'tie' && isOwner;
  const others = options.filter((option) => option.id !== plan.confirmed_option_id);

  // 상태에 따라 할 수 있는 보조 동작을 모은다. 비어 있으면 ⋯ 자체를 숨긴다.
  const menuActions: ActionSheetItem[] = [];

  // RLS 「plans: 생성자 또는 방장만 수정/삭제」 와 같은 조건.
  const canManage = plan.created_by === myId || isOwner;

  if (canManage && (plan.status === 'open' || plan.status === 'tie')) {
    menuActions.push({
      label: '정하기 고치기',
      onPress: () =>
        router.push({
          pathname: '/group/[id]/plan/[planId]/edit',
          params: { id: groupId, planId },
        }),
    });

    menuActions.push({
      label: '정하기 취소',
      destructive: true,
      onPress: () => void handleCancelPlan(),
      confirm: {
        title: '이 정하기를 취소할까요?',
        description: '정하기가 멈추고 되돌릴 수 없어요.',
        confirmLabel: '취소하기',
      },
    });
  }

  if (plan.status === 'resolved' && winner) {
    menuActions.push({
      label: '결과 공유하기',
      onPress: () => {
        void Share.share({
          message: buildResultMessage({
            groupName: group?.name,
            winner,
            meetAt: winner.starts_at ?? plan.meet_at,
            memberCount: members?.length ?? 0,
            groupId,
            planId,
          }),
        }).catch(() => undefined);
      },
    });
  }

  if (plan.status === 'no_winner' || plan.status === 'cancelled') {
    menuActions.push({
      label: '다시 만들기',
      onPress: () => router.push({ pathname: '/group/[id]/new-plan', params: { id: groupId } }),
    });
  }

  // 삭제는 어느 상태에서든 된다. 다만 확정된 것을 지우면 캘린더 일정까지 사라지므로
  // (events.plan_id on delete cascade) 그 경우만 문구를 다르게 쓴다.
  if (canManage) {
    menuActions.push({
      label: '정하기 삭제',
      destructive: true,
      onPress: () => void handleDeletePlan(),
      confirm: {
        title: '이 정하기를 지울까요?',
        description:
          plan.status === 'resolved'
            ? '정해진 약속과 캘린더 일정이 함께 사라져요. 되돌릴 수 없어요.'
            : '후보와 표가 전부 사라져요. 되돌릴 수 없어요.',
        confirmLabel: '지우기',
      },
    });
  }

  return (
    // 하단 플로팅 버튼이 홈 인디케이터를 침범하지 않게 bottom 을 넣는다.
    <Screen edges={['left', 'right', 'bottom']}>
      <Stack.Screen
        options={{
          title: plan.title,
          headerRight:
            menuActions.length === 0
              ? undefined
              : () => (
                  <Pressable
                    onPress={() => setMenuOpen(true)}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel="더보기"
                    className="pr-1"
                  >
                    <Ionicons name="ellipsis-horizontal" size={20} color="#1F2430" />
                  </Pressable>
                ),
        }}
      />

      <ScrollView contentContainerClassName="gap-3 pb-28 pt-2" showsVerticalScrollIndicator={false}>
        <StatusBanner
          plan={plan}
          optionCount={options.length}
          tiedCount={tiedIds.size}
          isOwner={isOwner ?? false}
          winnerStartsAt={winner?.starts_at ?? null}
        />

        {options.length === 0 ? (
          // 왜 후보가 없는 상태인지는 위 배너가 이미 말해 주므로 여기선 담백하게.
          <EmptyState
            emoji={isOpen ? '🍽️' : '🌱'}
            title={isOpen ? '아직 후보가 없어요' : '후보가 없었어요'}
            description={isOpen ? '먼저 하나 올려 볼까요?' : undefined}
          />
        ) : plan.status === 'resolved' ? (
          <>
            {winner ? (
              <OptionCard option={winner} variant="winner" resolvedAt={plan.resolved_at} />
            ) : null}
            {others.length > 0 ? (
              <>
                <Text className="mt-2 text-sm font-bold text-ink-muted" accessibilityRole="header">다른 후보들</Text>
                {others.map((option) => (
                  <OptionCard key={option.id} option={option} variant="readonly" />
                ))}
              </>
            ) : null}
          </>
        ) : (
          <View className={`gap-3 ${plan.status === 'cancelled' ? 'opacity-45' : ''}`}>
            {options.map((option) =>
              pickMode ? (
                <OptionPickCard
                  key={option.id}
                  option={option}
                  selectable={tiedIds.has(option.id)}
                  selected={picked === option.id}
                  onSelect={() => setPicked(option.id)}
                />
              ) : (
                <OptionCard
                  key={option.id}
                  option={option}
                  variant={isOpen ? 'vote' : 'readonly'}
                  tied={tiedIds.has(option.id)}
                  // 올린 사람이 탈퇴하면 created_by 가 null 이 되어 등록자도
                  // 방장도 못 지우는 후보가 남는다. 그때만 관리자에게 연다
                  // (RLS 「options: 주인 없는 후보는 정하기 관리자가 정리」와 같은 조건).
                  canDelete={
                    isOpen &&
                    (option.created_by === myId || (option.created_by === null && canManage))
                  }
                  onVote={(value) => void handleVote(option.id, value)}
                  onDelete={() => handleDelete(option.id, option.created_by === null)}
                />
              ),
            )}
          </View>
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

      {pickMode ? (
        <View className="absolute bottom-6 left-5 right-5">
          <Button
            label="이걸로 정할게요"
            size="lg"
            disabled={picked === null}
            loading={picking}
            onPress={() => {
              const option = options.find((candidate) => candidate.id === picked);
              if (option) handlePick(option);
            }}
          />
        </View>
      ) : null}

      <ActionSheet
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={plan.title}
        items={menuActions}
      />
    </Screen>
  );
}

/** 상태마다 색·아이콘·문구가 다른 머리말 배너. */
function StatusBanner({
  plan,
  optionCount,
  tiedCount,
  isOwner,
  winnerStartsAt,
}: {
  plan: DecisionPlan;
  optionCount: number;
  tiedCount: number;
  isOwner: boolean;
  /** kind='datetime' 은 meet_at 이 늘 비어 있고 이긴 후보의 starts_at 이 약속 시각이다. */
  winnerStartsAt: string | null;
}) {
  const banner = describeBanner(plan, optionCount, tiedCount, isOwner, winnerStartsAt);

  return (
    <View className={`flex-row items-start gap-3 rounded-2xl border px-5 py-3.5 ${banner.box}`}>
      <Ionicons name={banner.icon} size={20} color={banner.iconColor} />
      <View className="flex-1 gap-0.5">
        <Text className={`text-[15px] font-bold ${banner.titleColor}`}>{banner.title}</Text>
        <Text className="text-[13px] leading-5 text-ink-muted">{banner.description}</Text>
      </View>
    </View>
  );
}

interface BannerSpec {
  box: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  titleColor: string;
  title: string;
  description: string;
}

function describeBanner(
  plan: DecisionPlan,
  optionCount: number,
  tiedCount: number,
  isOwner: boolean,
  winnerStartsAt: string | null,
): BannerSpec {
  switch (plan.status) {
    case 'open': {
      const left = formatTimeLeftSentence(plan.closes_at);
      const meeting = plan.meet_at ? ` · ${formatDateTime(plan.meet_at)}에 만나요` : '';

      if (isClosingSoon(plan.closes_at)) {
        return {
          box: 'border-brand-200 bg-brand-100',
          icon: 'alert-circle-outline',
          iconColor: '#932E19',
          titleColor: 'text-brand-800',
          title: '곧 마감돼요!',
          description: `${left}${meeting}`,
        };
      }
      return {
        box: 'border-brand-100 bg-brand-50',
        icon: 'time-outline',
        iconColor: '#B9351A',
        titleColor: 'text-brand-700',
        title: '정하는 중',
        description: `${left}${meeting}`,
      };
    }

    case 'tie':
      return {
        box: 'border-brand-200 bg-brand-100',
        icon: 'git-compare-outline',
        iconColor: '#932E19',
        titleColor: 'text-brand-800',
        title: isOwner
          ? '동점이에요. 방장님이 골라 주세요'
          : '동점이에요. 방장님이 고르는 중이에요',
        description: isOwner
          ? `${tiedCount}개가 공동 1위예요. 동점인 후보 중에서만 고를 수 있어요.`
          : `${tiedCount}개가 공동 1위예요. 방장만 고를 수 있어요.`,
      };

    case 'resolved': {
      // confirm_plan_option 과 같은 규칙 — datetime 은 이긴 후보의 시각이 곧 약속 시각이다.
      const meetAt = plan.kind === 'datetime' ? (winnerStartsAt ?? plan.meet_at) : plan.meet_at;

      return {
        box: 'border-accent-300 bg-accent-100',
        icon: 'checkmark-circle-outline',
        iconColor: '#118069',
        titleColor: 'text-accent-700',
        title: '정해졌어요',
        description: meetAt
          ? `${formatDateTime(meetAt)} · 캘린더에 넣어 뒀어요`
          : '캘린더에 넣어 뒀어요',
      };
    }

    case 'no_winner':
      return {
        box: 'border-surface-border bg-surface-sunken',
        icon: 'help-circle-outline',
        iconColor: '#898F9A',
        titleColor: 'text-ink-muted',
        title: '못 정했어요',
        // 사유는 후보가 남아 있는지로 갈린다. DB 의 resolve_plan() 과 같은 갈림길.
        description:
          optionCount === 0
            ? '후보가 하나도 없이 마감됐어요.'
            : '확정 기준을 넘긴 후보가 없었어요.',
      };

    case 'cancelled':
      return {
        box: 'border-surface-border bg-surface-sunken',
        icon: 'close-circle-outline',
        iconColor: '#898F9A',
        titleColor: 'text-ink-muted',
        title: '취소됐어요',
        // 취소한 사람을 저장하지 않으므로 주체 없이 쓴다.
        description: '이 정하기는 취소됐어요.',
      };
  }
}

/**
 * 확정 결과를 공유할 문구.
 *
 * 와이어프레임 16 은 정사각 이미지 카드지만, 캡처(react-native-view-shot)는
 * 네이티브 모듈이라 Expo Go 개발 흐름을 깬다. 이미지는 EAS 빌드로 넘어갈 때
 * 붙이고, 지금은 같은 내용을 텍스트로 보낸다 — 추가 의존성이 없다.
 *
 * 링크는 그룹 멤버가 눌렀을 때 바로 그 투표로 가라고 붙인다.
 * 멤버가 아니면 RLS 에 막히므로 링크보다 본문이 주인공이다.
 */
function buildResultMessage({
  groupName,
  winner,
  meetAt,
  memberCount,
  groupId,
  planId,
}: {
  groupName?: string;
  winner: PlanOptionWithStats;
  meetAt: string | null;
  memberCount: number;
  groupId: string;
  planId: string;
}): string {
  const lines: string[] = [];

  lines.push(groupName ? `[${groupName}] 이걸로 정했어요` : '이걸로 정했어요');
  lines.push('');
  lines.push(winner.title);

  if (winner.road_address) lines.push(winner.road_address);
  if (meetAt) lines.push(formatDateTime(meetAt));

  lines.push('');
  if (memberCount > 0) lines.push(`${memberCount}명이 정했어요 · 다정해`);
  else lines.push('다정해');

  lines.push(`dajeonghae://group/${groupId}/plan/${planId}`);

  return lines.join('\n');
}

type OptionVariant = 'vote' | 'readonly' | 'winner';

function OptionCard({
  option,
  variant,
  tied = false,
  canDelete = false,
  resolvedAt,
  onVote,
  onDelete,
}: {
  option: PlanOptionWithStats;
  variant: OptionVariant;
  tied?: boolean;
  canDelete?: boolean;
  resolvedAt?: string | null;
  onVote?: (value: VoteValue) => void;
  onDelete?: () => void;
}) {
  const isWinner = variant === 'winner';

  return (
    <Card highlighted={isWinner}>
      <View className="gap-3">
        <View className="flex-row items-start gap-2">
          <View className="flex-1 gap-1">
            <View className="flex-row items-center gap-1.5">
              <Text className="flex-1 text-base font-bold text-ink">{option.title}</Text>
              {isWinner ? <Badge label="최종" tone="accent" /> : null}
              {tied ? <Badge label="공동 1위" tone="warning" /> : null}
            </View>

            <OptionMeta option={option} />

            <View className="mt-1 flex-row items-center gap-1.5">
              <Avatar
                nickname={option.creator?.nickname}
                uri={option.creator?.avatar_url}
                size="sm"
              />
              <Text className="text-xs text-ink-subtle">
                {option.creator?.nickname ?? '누군가'}님이 올림
              </Text>
            </View>

            {isWinner && resolvedAt ? (
              <Text className="mt-1 text-xs text-accent-700">
                {formatDateTime(resolvedAt)}에 정해졌어요
              </Text>
            ) : null}
          </View>

          {canDelete && onDelete ? (
            // 아이콘 17px 만으로는 최소 터치 영역 44px 에 못 미쳐 hitSlop 으로 채운다.
            <Pressable onPress={onDelete} hitSlop={14} accessibilityLabel="후보 지우기">
              <Ionicons name="trash-outline" size={16} color="#898F9A" />
            </Pressable>
          ) : null}
        </View>

        {isWinner ? (
          <Text className="text-[13px] text-ink-muted">
            좋아요 {option.likes} · 싫어요 {option.dislikes}
          </Text>
        ) : (
          <View className="flex-row gap-2">
            <VoteButton
              kind="like"
              count={option.likes}
              active={option.myVote === 1}
              disabled={variant !== 'vote'}
              onPress={() => onVote?.(1)}
            />
            <VoteButton
              kind="dislike"
              count={option.dislikes}
              active={option.myVote === -1}
              disabled={variant !== 'vote'}
              onPress={() => onVote?.(-1)}
            />
          </View>
        )}

        {isWinner ? <PlaceActions option={option} /> : null}
      </View>
    </Card>
  );
}

/**
 * 정해진 뒤 실제로 하는 일 — "여기 어디지", "어떻게 가지".
 * 카카오에서 고른 장소만 place_url·phone 을 갖는다. 직접 입력한 후보나
 * 시간·메뉴 후보에서는 줄 자체가 그려지지 않는다.
 *
 * 지도 SDK 는 쓰지 않는다. 네이티브 모듈이라 Expo Go 가 깨지는데,
 * place_url(카카오맵 장소 페이지)이 길찾기·리뷰·영업시간까지 다 품고 있다.
 */
function PlaceActions({ option }: { option: PlanOptionWithStats }) {
  if (!option.place_url && !option.phone) return null;

  return (
    <View className="flex-row gap-2 border-t border-surface-border pt-3">
      {option.place_url ? (
        <PlaceActionButton
          icon="map-outline"
          label="지도로 보기"
          // 브라우저가 안 열려도 앱이 죽으면 안 된다.
          onPress={() => void WebBrowser.openBrowserAsync(option.place_url!).catch(() => undefined)}
        />
      ) : null}

      {option.phone ? (
        <PlaceActionButton
          icon="call-outline"
          label="전화"
          onPress={() => void Linking.openURL(`tel:${option.phone}`).catch(() => undefined)}
        />
      ) : null}
    </View>
  );
}

function PlaceActionButton({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-surface-border active:bg-surface-sunken"
    >
      <Ionicons name={icon} size={16} color="#118069" />
      <Text className="text-sm font-semibold text-accent-700">{label}</Text>
    </Pressable>
  );
}

/** 동점일 때 방장이 고르는 라디오형 카드. 투표 카드와 레이아웃이 아예 달라 따로 둔다. */
function OptionPickCard({
  option,
  selectable,
  selected,
  onSelect,
}: {
  option: PlanOptionWithStats;
  selectable: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <Pressable
      onPress={onSelect}
      disabled={!selectable}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled: !selectable }}
      className={`rounded-2xl border bg-surface p-4 ${
        selected ? 'border-2 border-brand-500' : 'border-surface-border'
      } ${selectable ? 'active:opacity-70' : 'opacity-40'}`}
    >
      <View className="flex-row items-center gap-3">
        <Ionicons
          name={selected ? 'radio-button-on' : 'radio-button-off'}
          size={22}
          color={selected ? '#F4603C' : '#898F9A'}
        />
        <View className="flex-1 gap-1">
          <Text className="text-base font-bold text-ink">{option.title}</Text>
          <OptionMeta option={option} />
          <Text className="text-[13px] text-ink-muted">
            좋아요 {option.likes} · 싫어요 {option.dislikes}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

/** 주소·시간·메모 — 두 카드가 함께 쓴다. */
function OptionMeta({ option }: { option: PlanOptionWithStats }) {
  return (
    <>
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
    </>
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
  const activeClasses = isLike ? 'border-brand-500 bg-brand-500' : 'border-brand-100 bg-brand-100';
  const activeText = isLike ? 'text-white' : 'text-brand-800';
  const activeIcon = isLike ? '#FFFFFF' : '#932E19';

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      // 라벨을 주면 자식 Text(득표 수)가 낭독되지 않는다. 개수를 라벨에 넣는다.
      accessibilityLabel={`${isLike ? '좋아요' : '싫어요'} ${count}표`}
      accessibilityState={{ selected: active, disabled }}
      className={`h-11 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border ${
        active ? activeClasses : 'border-surface-border bg-surface'
      } ${disabled ? 'opacity-50' : 'active:opacity-70'}`}
    >
      <Ionicons
        name={isLike ? 'thumbs-up' : 'thumbs-down'}
        size={15}
        color={active ? activeIcon : '#898F9A'}
      />
      <Text className={`text-sm font-semibold ${active ? activeText : 'text-ink-muted'}`}>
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
