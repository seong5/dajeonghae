import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui';
import { NoPlans } from '@/components/NoPlans';
import { ConfirmedCard, GroupHeader, PlanRow, splitPlans } from '@/features/group';
import { useGroupStore } from '@/stores/groupStore';
import { usePlanStore } from '@/stores/planStore';

export default function GroupHomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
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
          {/* 확정된 건 끝난 게 아니라 앞으로 다가올 약속이다. 가장 먼저 궁금한 것. */}
          {resolved.length > 0 ? (
            <View className="gap-3">
              <SectionTitle>정해진 것</SectionTitle>
              {resolved.map((plan) => (
                <ConfirmedCard
                  key={plan.id}
                  plan={plan}
                  members={members}
                  onPress={() => openPlan(plan.id)}
                />
              ))}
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

          {closed.length > 0 ? (
            <View className="gap-3">
              <SectionTitle>지난 것들</SectionTitle>
              {closed.map((plan) => (
                <PlanRow key={plan.id} plan={plan} muted onPress={() => openPlan(plan.id)} />
              ))}
            </View>
          ) : null}
        </ScrollView>
      </View>

      {/* 진입점은 이 버튼 하나다 — 카드 안 CTA 도, 떠 있는 버튼도 두지 않는다. */}
      <View
        className="border-t border-surface-border bg-surface px-5 pt-3"
        style={{ paddingBottom: Math.max(insets.bottom, 20) }}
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
