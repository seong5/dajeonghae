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
import {
  HiddenCard,
  ReportSheet,
  displayNickname,
  type ReportTarget,
} from '@/features/moderation';
import { MeetAtCard, PlanHeader, ResultBars, Toast, type ToastAction } from '@/features/plan';
import { useRealtimePlan } from '@/hooks/useRealtimePlan';
import { formatDateTime, isPastDeadline, isTodayOrTomorrow, toDate } from '@/lib/format';
import { kakaoDirectionsUrl } from '@/lib/kakao';
import { useAuthStore } from '@/stores/authStore';
import { useGroupStore } from '@/stores/groupStore';
import { useModerationStore } from '@/stores/moderationStore';
import { REOPEN_NEEDS_DEADLINE, usePlanStore, type PlanOptionWithStats } from '@/stores/planStore';
import type { DecisionPlan, VoteValue } from '@/types/database';

/** 남은 시간 문구를 살아 있게 하는 간격 */
const TICK_MS = 30_000;

/** 토스트가 떠 있는 시간. CopyPill 의 되돌림과 맞춘다. */
const TOAST_MS = 1500;

/** 「되돌리기」가 붙은 토스트는 더 오래 둔다 — 1.5초로는 읽고 손을 옮길 수 없다. */
const TOAST_ACTION_MS = 5000;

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
  const reopenPlan = usePlanStore((state) => state.reopenPlan);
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
  const [toast, setToast] = useState<{ message: string; action?: ToastAction } | null>(null);

  // ── 신고 · 차단 ──
  // isBlocked / isHidden 은 렌더 중에 불린다. blocked · hidden 을 함께 구독해야
  // 목록이 바뀌었을 때 이 화면이 다시 그려진다 (selector 가 함수라 그것만으로는 안 된다).
  const blockUser = useModerationStore((state) => state.blockUser);
  const isBlocked = useModerationStore((state) => state.isBlocked);
  const isHidden = useModerationStore((state) => state.isHidden);
  useModerationStore((state) => state.blocked);
  useModerationStore((state) => state.hidden);
  const [reporting, setReporting] = useState<ReportTarget | null>(null);
  const [optionMenu, setOptionMenu] = useState<PlanOptionWithStats | null>(null);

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
    const timer = setTimeout(() => setToast(null), toast.action ? TOAST_ACTION_MS : TOAST_MS);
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

  // 취소를 무른다. 되돌리는 동작이라 확인 창으로 다시 묻지 않는다.
  const handleReopen = useCallback(async () => {
    setToast(null);
    try {
      await reopenPlan(planId, groupId);
      setToast({ message: '정하기를 다시 열었어요' });
    } catch (caught) {
      // 마감이 지난 정하기는 "언제까지 정할지" 를 다시 받아야 연다.
      if (caught instanceof Error && caught.message === REOPEN_NEEDS_DEADLINE) {
        router.push({
          pathname: '/group/[id]/plan/[planId]/edit',
          params: { id: groupId, planId, reopen: '1' },
        });
        return;
      }
      Alert.alert('앗', caught instanceof Error ? caught.message : '다시 열지 못했어요');
    }
  }, [planId, groupId, reopenPlan, router]);

  // 확인은 시트 안에서 끝나므로 (ActionSheetItem.confirm) 여기서는 동작만 한다.
  // 되돌릴 수 있는 동작이라, 끝나고 토스트에 무를 길을 같이 띄운다.
  const handleCancelPlan = useCallback(async () => {
    try {
      await cancelPlan(planId, groupId);
      // cancelPlan 은 그룹의 목록만 다시 읽는다. 지금 보고 있는 화면의
      // plan.status 는 상세를 다시 읽어야 바뀐다.
      await fetchPlanDetail(planId);
      setToast({
        message: '정하기를 취소했어요',
        action: { label: '되돌리기', onPress: () => void handleReopen() },
      });
    } catch (caught) {
      Alert.alert('앗', caught instanceof Error ? caught.message : '취소하지 못했어요');
    }
  }, [planId, groupId, cancelPlan, fetchPlanDetail, handleReopen]);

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

  // 「지금 손댈 수 있는가」는 status 만으로 정해지지 않는다. 확정은 매분 도는 cron 이
  // 찍으므로 **마감 시각이 지나고도 status 가 open 인 구간이 1분쯤 있고**, 그때 투표나
  // 후보 등록을 보내면 서버(RLS)가 막는다. 누를 수 있게 두면 눌러 보고 실패하는 셈이라,
  // 머리가 「곧 결과가 나와요」로 넘어가는 것과 **같은 판정(isPastDeadline)** 으로
  // 함께 닫는다. 30초마다 다시 그리므로(TICK_MS) 마감이 지나면 저절로 넘어간다.
  const canVote = isOpen && !isPastDeadline(plan.closes_at);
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

  // 코랄(primary)은 이 화면에 하나뿐이어야 한다 — 그래야 다음에 할 일이 하나로 읽힌다.
  // 다만 그 하나가 늘 「공유하기」일 이유는 없다. 공유는 정해진 직후에 할 일이고,
  // 만나는 날이 되면 할 일은 길을 찾는 것이다. 그날이 오면 둘의 색을 맞바꾼다.
  const goingToday = meetAt !== null && directionsUrl !== null && isTodayOrTomorrow(meetAt);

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

  // 신고해서 가려 둔 후보 수. 화면의 후보 수가 왜 다른지 알려 주는 데만 쓴다 —
  // 득표와 확정은 서버가 세므로 여기서 뺀 것이 결과에 영향을 주지 않는다.
  const hiddenOptionCount = options.filter((option) => isHidden('option', option.id)).length;

  // 상태에 따라 할 수 있는 보조 동작을 모은다. 비어 있으면 ⋯ 자체를 숨긴다.
  const menuActions: ActionSheetItem[] = [];

  // RLS 「plans: 생성자 또는 방장만 수정/삭제」 와 같은 조건.
  const canManage = plan.created_by === myId || isOwner;
  const isCancelled = plan.status === 'cancelled';

  // 취소와 삭제가 무엇을 남기고 무엇을 없애는지는 숫자로 말하는 편이 빠르다.
  // 다만 후보가 아직 없으면 "후보 0개와 표 0개" 는 세지 않느니만 못하다.
  const voteCount = options.reduce((sum, option) => sum + option.likes + option.dislikes, 0);
  const stakes = options.length > 0 ? `후보 ${options.length}개와 표 ${voteCount}개` : null;

  // ── 후보 카드의 ⋯ ──
  //
  // 신고 · 차단은 남의 후보에만, 지우기는 권한이 있을 때만. 셋 다 없으면
  // (= 진행 중이 아닌 내 후보) 카드에서 ⋯ 자체를 숨긴다.
  const optionActions: ActionSheetItem[] = [];
  if (optionMenu) {
    const mine = optionMenu.created_by === myId;
    const author = optionMenu.created_by;
    const authorName = optionMenu.creator?.nickname ?? '올린 분';

    if (!mine) {
      optionActions.push({
        label: '신고하기',
        icon: 'flag-outline',
        description: '바로 가려 드리고, 운영자가 24시간 안에 확인해요.',
        onPress: () => setReporting({ type: 'option', id: optionMenu.id }),
      });

      // 탈퇴한 사람(created_by 가 null)은 차단할 대상이 없다.
      if (author && !isBlocked(author)) {
        optionActions.push({
          label: `${authorName}님 차단하기`,
          icon: 'eye-off-outline',
          description: '이 분이 올린 후보와 이름이 나에게만 가려져요. 표는 그대로예요.',
          onPress: async () => {
            try {
              await blockUser({ id: author, nickname: optionMenu.creator?.nickname ?? null });
            } catch (caught) {
              Alert.alert('앗', caught instanceof Error ? caught.message : '실패했어요');
            }
          },
          confirm: {
            title: `${authorName}님을 차단할까요?`,
            description:
              '이 분이 올린 후보와 이름이 회원님께만 가려져요.\n' +
              '상대는 알 수 없고, 투표 결과는 그대로예요.',
            confirmLabel: '차단하기',
          },
        });
      }
    }

    if (canVote && (mine || canManage)) {
      optionActions.push({
        label: '후보 지우기',
        icon: 'trash-outline',
        description: '받은 표도 같이 사라져요.',
        destructive: true,
        onPress: () => handleDelete(optionMenu.id, optionMenu.created_by === null),
      });
    }
  }

  // 취소한 사람의 이름은 이미 들고 있는 멤버 목록에서 찾는다 — 이것 하나 때문에
  // fetchPlanDetail 의 select 에 조인을 더할 일은 아니다.
  // 탈퇴하면 cancelled_by 가 null 이 되고, 그때는 주체 없는 문구로 돌아간다.
  const canceller = plan.cancelled_by
    ? members?.find((member) => member.user_id === plan.cancelled_by)?.profile
    : null;
  const cancelledBy = canceller
    ? { name: canceller.nickname, isMe: plan.cancelled_by === myId }
    : null;

  if (canManage && (plan.status === 'open' || plan.status === 'tie')) {
    menuActions.push({
      label: '정하기 고치기',
      icon: 'create-outline',
      onPress: () =>
        router.push({
          pathname: '/group/[id]/plan/[planId]/edit',
          params: { id: groupId, planId },
        }),
    });

    // 빨간 글자를 일부러 벗겼다. 취소는 표를 하나도 건드리지 않고 다시 열 수도 있다 —
    // 아래 「정하기 삭제」와 같은 색으로 두면 둘이 같은 무게로 읽힌다.
    menuActions.push({
      label: '정하기 취소',
      icon: 'pause-circle-outline',
      description: '투표만 멈춰요. 다시 열 수 있어요.',
      onPress: () => void handleCancelPlan(),
      confirm: {
        title: '이 정하기를 취소할까요?',
        description: stakes
          ? `투표가 멈춰요. ${stakes}는 그대로 남고, 언제든 다시 열 수 있어요.`
          : '투표가 멈춰요. 언제든 다시 열 수 있어요.',
        confirmLabel: '취소하기',
      },
    });
  }

  if (canManage && isCancelled) {
    menuActions.push({
      label: '정하기 다시 열기',
      icon: 'play-circle-outline',
      description: '후보와 표를 그대로 두고 다시 투표해요.',
      // 되돌리는 동작이라 확인을 붙이지 않는다. 잘못 눌러도 다시 취소하면 그만이다.
      onPress: () => void handleReopen(),
    });
  }

  // 공유는 확정 화면의 버튼으로 나갔다. 전화는 자주 쓰는 일이 아니라 여기 둔다.
  if (isResolved && winner?.phone) {
    menuActions.push({
      label: '전화 걸기',
      icon: 'call-outline',
      onPress: () => void Linking.openURL(`tel:${winner.phone}`).catch(() => undefined),
    });
  }

  // 다시 열 수 있는 사람에게는 이걸 안 보인다 — 「다시 열기」가 후보와 표를 그대로
  // 살려 주는데 옆에 빈손으로 시작하는 길을 나란히 두면 무엇이 다른지 또 헷갈린다.
  // 못 정한 것은 되살릴 게 없으므로 누구에게나 남는다.
  if (plan.status === 'no_winner' || (isCancelled && !canManage)) {
    menuActions.push({
      label: '다시 만들기',
      icon: 'add-circle-outline',
      description: '새 정하기를 처음부터 시작해요.',
      onPress: () => router.push({ pathname: '/group/[id]/new-plan', params: { id: groupId } }),
    });
  }

  // 신고는 상태와 무관하게 늘 있다. 내가 만든 정하기는 신고할 이유가 없으므로 뺀다.
  if (plan.created_by !== myId) {
    menuActions.push({
      label: '정하기 신고',
      icon: 'flag-outline',
      description: '운영자가 24시간 안에 확인해요. 만든 분은 알 수 없어요.',
      onPress: () => setReporting({ type: 'plan', id: planId }),
    });
  }

  // 삭제는 어느 상태에서든 된다. 다만 확정된 것을 지우면 캘린더 일정까지 사라지므로
  // (events.plan_id on delete cascade) 그 경우만 문구를 다르게 쓴다.
  // 이 화면에서 되돌릴 수 없는 동작은 이것 하나뿐이라, 빨간 글자도 이것 하나다.
  if (canManage) {
    menuActions.push({
      label: '정하기 삭제',
      icon: 'trash-outline',
      description: '후보와 표까지 완전히 사라져요.',
      destructive: true,
      onPress: () => void handleDeletePlan(),
      confirm: {
        title: '이 정하기를 지울까요?',
        description: isResolved
          ? '정해진 약속과 캘린더 일정이 함께 사라져요. 되돌릴 수 없어요.'
          : stakes
            ? `${stakes}가 완전히 사라져요. 되돌릴 수 없어요.`
            : '이 정하기가 완전히 사라져요. 되돌릴 수 없어요.',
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
        cancelledBy={cancelledBy}
        onBack={goBack}
        onMenu={menuActions.length === 0 ? undefined : () => setMenuOpen(true)}
        onCopiedAddress={() => setToast({ message: '주소를 복사했어요' })}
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
                      tone={goingToday ? 'brand' : 'accent'}
                      // 브라우저가 안 열려도 앱이 죽으면 안 된다.
                      onPress={() =>
                        void WebBrowser.openBrowserAsync(directionsUrl).catch(() => undefined)
                      }
                    />
                  ) : null}
                  <ActionTile
                    icon="share-outline"
                    label="공유하기"
                    tone={goingToday ? 'accent' : 'brand'}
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
              emoji={canVote ? '🍽️' : '🌱'}
              title={canVote ? '아직 후보가 없어요' : '후보가 없었어요'}
              description={canVote ? '먼저 하나 올려 볼까요?' : undefined}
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
                ) : // 신고한 후보는 아예 그리지 않는다. 차단(접기)보다 강한 조치다.
                isHidden('option', option.id) ? null : (
                  <OptionCard
                    key={option.id}
                    option={option}
                    variant={canVote ? 'vote' : 'readonly'}
                    tied={tiedIds.has(option.id)}
                    blocked={isBlocked(option.created_by)}
                    onVote={(value) => void handleVote(option.id, value)}
                    // 할 수 있는 게 하나도 없으면 ⋯ 를 아예 숨긴다 —
                    // 마감된 정하기에 올린 내 후보가 그렇다.
                    onMenu={
                      option.created_by !== myId ||
                      (canVote && (option.created_by === myId || canManage))
                        ? () => setOptionMenu(option)
                        : undefined
                    }
                  />
                ),
              )}

              {/* 왜 후보 수가 화면과 다른지 말해 준다. 아무 설명 없이 사라지면 버그로 읽힌다. */}
              {hiddenOptionCount > 0 ? (
                <Text className="py-1 text-center text-xs text-ink-muted">
                  신고해서 가려 둔 후보 {hiddenOptionCount}개는 보이지 않아요
                </Text>
              ) : null}
            </View>
          )}

          {loading ? (
            <Text className="py-2 text-center text-xs text-ink-subtle">갱신 중…</Text>
          ) : null}
        </ScrollView>
      </View>

      {canVote ? (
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

      {/*
        ⋯ 안에만 두면 취소해 놓고 되돌리는 길을 못 찾는다. 토스트는 5초면 사라지고,
        그 뒤에 마음이 바뀌는 편이 오히려 흔하다. 두 번째 색(secondary)인 것은
        되돌리기가 이 화면에서 권하는 일은 아니기 때문이다.

        토스트에 「되돌리기」가 떠 있는 동안은 감춘다 — 같은 일을 하는 것 둘이
        위아래로 겹쳐 서면 서로 다른 일처럼 보인다. 토스트가 사라지면서 이 버튼이
        자리를 넘겨받는다.
      */}
      {isCancelled && canManage && !toast?.action ? (
        <View className="absolute left-5 right-5" style={{ bottom: bottomBar }}>
          <Button
            label="다시 열기"
            variant="secondary"
            size="lg"
            onPress={() => void handleReopen()}
          />
        </View>
      ) : null}

      {toast ? (
        <Toast
          message={toast.message}
          action={toast.action}
          // 되돌리기가 붙은 토스트는 버튼을 감추고 그 자리에 선다.
          raised={canVote || pickMode || (isCancelled && canManage && !toast.action)}
        />
      ) : null}

      <ActionSheet
        visible={optionMenu !== null}
        onClose={() => setOptionMenu(null)}
        title={optionMenu?.title}
        items={optionActions}
      />

      <ReportSheet target={reporting} onClose={() => setReporting(null)} />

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
 * **둘 중 하나만 코랄(primary)입니다** — 이 화면에서 유일한 코랄 면이라 다음에 할 일이
 * 하나로 읽힙니다. 나머지 하나는 민트로, 확정을 나타내는 색 안에 머무릅니다.
 *
 * 어느 쪽이 코랄인지는 **날짜가 정합니다**(호출부의 `goingToday`). 정해진 직후에는
 * 알리는 것이 할 일이라 공유가 코랄이고, 만나는 날이 오면 길찾기로 넘어갑니다.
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
  blocked = false,
  onVote,
  onMenu,
}: {
  option: PlanOptionWithStats;
  variant: OptionVariant;
  tied?: boolean;
  /** 올린 사람을 내가 차단했다. 카드를 접고, 「보기」를 누르면 그대로 보여 준다. */
  blocked?: boolean;
  onVote?: (value: VoteValue) => void;
  /** 신고 · 차단 · 지우기 시트를 연다. 셋 다 못 하면 undefined 라 ⋯ 가 안 나온다. */
  onMenu?: () => void;
}) {
  const card = (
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
                nickname={displayNickname(option.creator, blocked)}
                uri={blocked ? null : option.creator?.avatar_url}
                size="sm"
              />
              <Text className="text-xs text-ink-subtle">
                {blocked ? displayNickname(option.creator, true) : (option.creator?.nickname ?? '누군가')}
                님이 올림
              </Text>
            </View>
          </View>

          {onMenu ? (
            // 아이콘 19px 만으로는 최소 터치 영역 44px 에 못 미쳐 hitSlop 으로 채운다.
            // 휴지통 하나였던 자리다 — 신고 · 차단이 붙으면서 시트로 바뀌었다.
            <Pressable onPress={onMenu} hitSlop={14} accessibilityLabel={`${option.title} 관리`}>
              <Ionicons name="ellipsis-horizontal" size={19} color="#898F9A" />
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

  // 차단은 카드를 **없애지 않는다.** 없애면 「후보 3개」인데 둘만 보이고,
  // 그 후보가 확정되면 결과를 설명할 방법이 없다 (표는 그대로 세어진다).
  if (!blocked) return card;

  return <HiddenCard label="차단한 분이 올린 후보예요">{card}</HiddenCard>;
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
