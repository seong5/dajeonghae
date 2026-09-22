import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Button, useBottomBarOffset } from '@/components/ui';
import { NoPlans } from '@/components/NoPlans';
import {
  ConfirmedCard,
  GroupHeader,
  PlanRow,
  planEndedAt,
  splitConfirmedByTime,
  splitPlans,
} from '@/features/group';
import { useGroupStore } from '@/stores/groupStore';
import { usePlanStore } from '@/stores/planStore';

// 접었을 때 보여 주는 개수. 홈 탭의 TASK_LIMIT 과 같은 값이다.
//
// 「고르는 중」에는 쓰지 않는다 — 표를 눌러야 할 것들이라, 행동이 필요한 목록을 접으면
// 이 화면의 목적이 사라진다.
const COLLAPSED = 3;

export default function GroupHomeScreen() {
  const router = useRouter();
  const bottom = useBottomBarOffset();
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

  // 접힌 상태가 기본이다. 화면을 나갔다 오면 다시 접힌다 — 어딘가 저장할 값어치가 없다.
  const [showAllConfirmed, setShowAllConfirmed] = useState(false);
  const [showAllPast, setShowAllPast] = useState(false);

  const { confirmed, open, past } = useMemo(() => {
    const { open, resolved, closed } = splitPlans(plans ?? []);
    const { upcoming, past } = splitConfirmedByTime(resolved);

    return {
      confirmed: upcoming,
      open,
      // 지난 확정과 무산·취소가 한 통에 들어간다. 둘 다 "끝난 것" 이고, 나눠 두면
      // 섹션이 넷이 되어 정작 봐야 할 「고르는 중」이 더 밀린다.
      past: [...past, ...closed].sort((a, b) => planEndedAt(b) - planEndedAt(a)),
    };
  }, [plans]);

  const openSettings = () =>
    router.push({ pathname: '/group/[id]/settings', params: { id: groupId } });

  const openPlan = (planId: string) =>
    router.push({ pathname: '/group/[id]/plan/[planId]', params: { id: groupId, planId } });

  return (
    <View className="flex-1 bg-surface">
      {/* 머리가 코랄이라 상태바 글자는 흰색이어야 한다. 이 화면을 벗어나면 되돌아간다. */}
      <StatusBar style="light" />

      <GroupHeader
        name={group?.name ?? ''}
        imageUrl={group?.image_url}
        members={members}
        // 딥링크로 바로 들어오면 돌아갈 곳이 없다. 그때는 목록으로 보낸다.
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        onSettings={openSettings}
        onInvite={openSettings}
      />

      {/* 본문 시트. 머리 위로 14 겹쳐 올라가면서 둥근 모서리 사이로 코랄이 비친다. */}
      <View className="-mt-3.5 flex-1 overflow-hidden rounded-t-3xl bg-surface-sunken">
        <ScrollView
          contentContainerClassName="gap-6 px-5 pb-6 pt-6"
          showsVerticalScrollIndicator={false}
        >
          {/* 확정된 건 끝난 게 아니라 앞으로 다가올 약속이다. 가장 먼저 궁금한 것.
              지난 약속은 아래 「지난 것들」로 내려간다 (splitConfirmedByTime). */}
          {confirmed.length > 0 ? (
            <View className="gap-3">
              <SectionTitle>정해진 것</SectionTitle>
              {confirmed.slice(0, showAllConfirmed ? undefined : COLLAPSED).map((plan) => (
                <ConfirmedCard
                  key={plan.id}
                  plan={plan}
                  members={members}
                  onPress={() => openPlan(plan.id)}
                />
              ))}
              <ShowMore
                total={confirmed.length}
                expanded={showAllConfirmed}
                onToggle={() => setShowAllConfirmed((value) => !value)}
              />
            </View>
          ) : null}

          <View className="gap-3">
            <SectionTitle count={open.length}>고르는 중</SectionTitle>
            {open.length === 0 ? (
              <NoPlans description={'"어디서 만날까?", "뭐 먹을까?"\n아래 버튼으로 하나 올려 볼까요?'} />
            ) : (
              open.map((plan) => (
                <PlanRow key={plan.id} plan={plan} onPress={() => openPlan(plan.id)} />
              ))
            )}
          </View>

          {past.length > 0 ? (
            <View className="gap-3">
              <SectionTitle>지난 것들</SectionTitle>
              {past.slice(0, showAllPast ? undefined : COLLAPSED).map((plan) => (
                <PlanRow key={plan.id} plan={plan} muted onPress={() => openPlan(plan.id)} />
              ))}
              <ShowMore
                total={past.length}
                expanded={showAllPast}
                onToggle={() => setShowAllPast((value) => !value)}
              />
            </View>
          ) : null}
        </ScrollView>
      </View>

      {/* 진입점은 이 버튼 하나다 — 카드 안 CTA 도, 떠 있는 버튼도 두지 않는다. */}
      <View
        className="border-t border-surface-border bg-surface px-5 pt-3"
        style={{ paddingBottom: bottom }}
      >
        <Button
          label="정하기 만들기"
          size="lg"
          className="w-full"
          onPress={() =>
            router.push({ pathname: '/group/[id]/new-plan', params: { id: groupId } })
          }
          icon={<Ionicons name="add" size={19} color="#FFFFFF" />}
        />
      </View>
    </View>
  );
}

/**
 * 목록 끝의 펼치기·접기. 접었을 때보다 적으면 아무것도 그리지 않는다.
 *
 * 제목 옆이 아니라 목록 **아래**에 두는 이유: 「더 보기」는 목록이 끝난 자리에서 읽혀야
 * 자연스럽고, 제목 옆에 두면 개수 배지와 나란히 놓여 서로를 흐린다.
 */
function ShowMore({
  total,
  expanded,
  onToggle,
}: {
  total: number;
  expanded: boolean;
  onToggle: () => void;
}) {
  if (total <= COLLAPSED) return null;

  const label = expanded ? '접기' : `${total - COLLAPSED}개 더 보기`;

  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="button"
      // 상태를 읽어 주게 한다 — 라벨만으로는 지금 펼쳐져 있는지 화면 낭독으로 알 수 없다.
      accessibilityState={{ expanded }}
      // py-2.5 + 13px 글자 ≈ 38. 44 를 채우려고 hitSlop 을 얹는다 — 높이를 키우면
      // 목록 아래에 붙은 이 줄이 카드처럼 보여서 누를 것이 하나 더 있는 것처럼 읽힌다.
      hitSlop={3}
      className="items-center rounded-xl border border-surface-border bg-surface py-2.5 active:opacity-70"
    >
      <Text className="text-[13px] font-semibold text-ink-muted">{label}</Text>
    </Pressable>
  );
}

/** 섹션 이름. count 를 주면 이름 옆에 개수 알약이 붙는다 (0 이면 안 붙는다). */
function SectionTitle({ children, count }: { children: string; count?: number }) {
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
    </View>
  );
}
