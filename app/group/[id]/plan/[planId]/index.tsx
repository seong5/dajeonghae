import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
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
  useBottomBarOffset,
  type ActionSheetItem,
} from '@/components/ui';
import { dayKey } from '@/features/calendar/MonthGrid';
import { MeetAtCard, PlanHeader, ResultBars, Toast } from '@/features/plan';
import { useRealtimePlan } from '@/hooks/useRealtimePlan';
import { formatDateTime, toDate } from '@/lib/format';
import { kakaoDirectionsUrl } from '@/lib/kakao';
import { useAuthStore } from '@/stores/authStore';
import { useGroupStore } from '@/stores/groupStore';
import { usePlanStore, type PlanOptionWithStats } from '@/stores/planStore';
import type { DecisionPlan, VoteValue } from '@/types/database';

/** 남은 시간 문구를 살아 있게 하는 간격 */
const TICK_MS = 30_000;

/** 토스트가 떠 있는 시간. CopyAddressPill 의 되돌림과 맞춘다. */
const TOAST_MS = 1500;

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
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!members) void fetchMembers(groupId).catch(() => undefined);
  }, [members, groupId, fetchMembers]);

  // 마감 카운트다운이 멈춰 보이지 않게 주기적으로 다시 그린다.
  useEffect(() => {
    const timer = setInterval(() => forceTick((n) => n + 1), TICK_MS);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (toast === null) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  // 바닥에 서는 것(버튼 · 토스트)이 홈 인디케이터를 넘게 하는 거리. 셋이 같은 값을 쓴다.
  const bottomBar = useBottomBarOffset();

  const goBack = useCallback(() => {
    // 알림을 눌러 바로 들어오면 돌아갈 곳이 없다. 그때는 그룹으로 보낸다.
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/group/[id]', params: { id: groupId } });
  }, [router, groupId]);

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
      <View className="flex-1 bg-surface-sunken">
        <PlanHeader plan={null} onBack={goBack} />
        <Loading />
      </View>
    );
  }

  const { plan, options } = detail;
  const isOpen = plan.status === 'open';
  const isResolved = plan.status === 'resolved';
  const isOwner = group?.role === 'owner';
  const winner = options.find((option) => option.id === plan.confirmed_option_id) ?? null;

  // 동점일 때만 의미가 있다. 방장은 이 중에서만 고를 수 있고,
  // 멤버에게는 "공동 1위" 표시용으로 쓴다.
  const tiedIds =
    plan.status === 'tie'
      ? new Set(getTiedOptions(plan, options, members?.length ?? 0).map((option) => option.id))
      : EMPTY_IDS;

  const pickMode = plan.status === 'tie' && isOwner;

  // confirm_plan_option 과 같은 규칙 — datetime 은 이긴 후보의 시각이 곧 약속 시각이다.
  const meetAt = plan.kind === 'datetime' ? (winner?.starts_at ?? plan.meet_at) : plan.meet_at;
  const directionsUrl = winner ? kakaoDirectionsUrl(winner) : null;

  const shareResult = () => {
    if (!winner) return;
    void Share.share({
      message: buildResultMessage({
        groupName: group?.name,
        winner,
        meetAt,
        memberCount: members?.length ?? 0,
        groupId,
        planId,
      }),
    }).catch(() => undefined);
  };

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

  // 공유는 확정 화면의 버튼으로 나갔다. 전화는 자주 쓰는 일이 아니라 여기 둔다.
  if (isResolved && winner?.phone) {
    menuActions.push({
      label: '전화 걸기',
      onPress: () => void Linking.openURL(`tel:${winner.phone}`).catch(() => undefined),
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
        description: isResolved
          ? '정해진 약속과 캘린더 일정이 함께 사라져요. 되돌릴 수 없어요.'
          : '후보와 표가 전부 사라져요. 되돌릴 수 없어요.',
        confirmLabel: '지우기',
      },
    });
  }

  return (
    <View className="flex-1 bg-surface-sunken">
      <PlanHeader
        plan={plan}
        winner={winner}
        optionCount={options.length}
        tiedCount={tiedIds.size}
        isOwner={isOwner ?? false}
        onBack={goBack}
        onMenu={menuActions.length === 0 ? undefined : () => setMenuOpen(true)}
        onCopiedAddress={() => setToast('주소를 복사했어요')}
      />

      {/* 머리 위로 겹쳐 올라가는 본문 시트. 그룹 홈과 같은 골격이다. */}
      <View className="-mt-3.5 flex-1 overflow-hidden rounded-t-3xl bg-surface-sunken">
        <ScrollView
          contentContainerClassName="gap-5 px-5 pt-[22px]"
          // 마지막 카드가 하단 버튼에 가리지 않도록 버튼 자리(오프셋 + 높이 56)에 여백을 더한다.
          contentContainerStyle={{ paddingBottom: bottomBar + 56 + 16 }}
          showsVerticalScrollIndicator={false}
        >
          {isResolved ? (
            <>
              {meetAt ? (
                <MeetAtCard
                  meetAt={meetAt}
                  onOpen={() =>
                    router.push({
                      pathname: '/(tabs)/calendar',
                      // ISO 문자열을 잘라 쓰면 UTC 날짜가 나온다 — 새벽 약속이 하루 앞으로
                      // 밀린다. 캘린더가 쓰는 것과 같은 dayKey 로 현지 날짜를 만든다.
                      params: { date: dayKey(toDate(meetAt)) },
                    })
                  }
                />
              ) : null}

              {winner ? (
                <View className="flex-row gap-2.5">
                  {directionsUrl ? (
                    <ActionTile
                      icon="location-outline"
                      label="길찾기"
                      tone="accent"
                      // 브라우저가 안 열려도 앱이 죽으면 안 된다.
                      onPress={() =>
                        void WebBrowser.openBrowserAsync(directionsUrl).catch(() => undefined)
                      }
                    />
                  ) : null}
                  <ActionTile
                    icon="share-outline"
                    label="공유하기"
                    tone="brand"
                    onPress={shareResult}
                  />
                </View>
              ) : null}

              <ResultBars
                options={options}
                winnerId={plan.confirmed_option_id}
                closesAt={plan.closes_at}
              />
            </>
          ) : options.length === 0 ? (
            // 왜 후보가 없는 상태인지는 머리가 이미 말해 주므로 여기선 담백하게.
            <EmptyState
              emoji={isOpen ? '🍽️' : '🌱'}
              title={isOpen ? '아직 후보가 없어요' : '후보가 없었어요'}
              description={isOpen ? '먼저 하나 올려 볼까요?' : undefined}
            />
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

          {loading ? (
            <Text className="py-2 text-center text-xs text-ink-subtle">갱신 중…</Text>
          ) : null}
        </ScrollView>
      </View>

      {isOpen ? (
        <View className="absolute left-5 right-5" style={{ bottom: bottomBar }}>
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
        <View className="absolute left-5 right-5" style={{ bottom: bottomBar }}>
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

      {toast ? <Toast message={toast} raised={isOpen || pickMode} /> : null}

      <ActionSheet
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={plan.title}
        items={menuActions}
      />
    </View>
  );
}

/**
 * 확정 화면의 큰 액션 두 개.
 *
 * 공유만 코랄(primary)입니다 — 이 화면에서 유일한 코랄 면이라 다음에 할 일이 하나로 읽힙니다.
 * 길찾기는 민트로, 확정을 나타내는 색 안에 머무릅니다.
 */
function ActionTile({
  icon,
  label,
  tone,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  tone: 'accent' | 'brand';
  onPress: () => void;
}) {
  const accent = tone === 'accent';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className={`h-[52px] flex-1 flex-row items-center justify-center gap-2 rounded-[14px] ${
        accent ? 'bg-accent-100 active:opacity-70' : 'bg-brand-500 active:bg-brand-600'
      }`}
    >
      <Ionicons name={icon} size={19} color={accent ? '#0E6B58' : '#FFFFFF'} />
      <Text className={`text-[15px] font-semibold ${accent ? 'text-accent-800' : 'text-white'}`}>
        {label}
      </Text>
    </Pressable>
  );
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

type OptionVariant = 'vote' | 'readonly';

function OptionCard({
  option,
  variant,
  tied = false,
  canDelete = false,
  onVote,
  onDelete,
}: {
  option: PlanOptionWithStats;
  variant: OptionVariant;
  tied?: boolean;
  canDelete?: boolean;
  onVote?: (value: VoteValue) => void;
  onDelete?: () => void;
}) {
  return (
    <Card>
      <View className="gap-3">
        <View className="flex-row items-start gap-2">
          <View className="flex-1 gap-1">
            <View className="flex-row items-center gap-1.5">
              <Text className="flex-1 text-base font-bold text-ink">{option.title}</Text>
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
          </View>

          {canDelete && onDelete ? (
            // 아이콘 17px 만으로는 최소 터치 영역 44px 에 못 미쳐 hitSlop 으로 채운다.
            <Pressable onPress={onDelete} hitSlop={14} accessibilityLabel="후보 지우기">
              <Ionicons name="trash-outline" size={16} color="#898F9A" />
            </Pressable>
          ) : null}
        </View>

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
      </View>
    </Card>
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
        <Text className="text-xs text-ink-muted" numberOfLines={1}>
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
