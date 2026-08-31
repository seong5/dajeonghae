import { addHours } from 'date-fns';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { DateTimeField, snapUpToStep } from '@/components/DateTimeField';
import { Button, Field, Loading, Screen } from '@/components/ui';
import { toDate } from '@/lib/format';
import { usePlanStore } from '@/stores/planStore';

// ============================================================
// 정하기 고치기.
//
// 열 수 있는 건 제목과 마감뿐이다:
//   종류    — 후보 입력 방식이 통째로 달라져 이미 올라온 후보가 무의미해진다
//   만나는 시각 — 확정 시점에 events 행이 이미 만들어진다. 나중에 바꾸면 일정과 어긋난다
//
// 진입도 open·tie 에서만 열린다 (plan/[planId] 의 더보기 시트).
//
// ── reopen 모드 ─────────────────────────────────────────────
// 마감이 지난 채로 취소된 정하기를 「다시 열기」로 되살릴 때도 이 화면이 뜬다.
// 그냥 열면 1분 안에 cron 이 확정해 버리므로 "언제까지 정할지" 를 다시 받아야 하는데,
// 받는 것이 여기서 이미 받는 것과 똑같아서 화면을 따로 만들지 않았다.
// ============================================================

export default function EditPlanScreen() {
  const router = useRouter();
  const { id: groupId, planId, reopen } = useLocalSearchParams<{
    id: string;
    planId: string;
    reopen?: string;
  }>();

  const isReopen = reopen === '1';

  const detail = usePlanStore((state) => state.detailByPlan[planId]);
  const updatePlan = usePlanStore((state) => state.updatePlan);
  const reopenPlan = usePlanStore((state) => state.reopenPlan);

  const plan = detail?.plan;
  const screenTitle = isReopen ? '정하기 다시 열기' : '정하기 고치기';

  const [title, setTitle] = useState(plan?.title ?? '');
  const [closesAt, setClosesAt] = useState(() => {
    // 다시 열 때 지난 마감을 그대로 보여 주면 저장이 막힌 채로 시작한다.
    // 새로 만들 때와 같은 기본값(24시간 뒤)에서 출발한다.
    if (isReopen) return snapUpToStep(addHours(new Date(), 24));
    return plan ? snapUpToStep(toDate(plan.closes_at)) : snapUpToStep(new Date());
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!plan) {
    return (
      <Screen>
        <Stack.Screen options={{ title: screenTitle }} />
        <Loading />
      </Screen>
    );
  }

  // 다시 열기는 마감을 새로 정하는 것 자체가 할 일이라 "바뀐 게 없으면 잠금" 이 없다.
  const dirty =
    isReopen ||
    title.trim() !== plan.title ||
    closesAt.getTime() !== toDate(plan.closes_at).getTime();

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      if (isReopen) {
        await reopenPlan(planId, groupId, closesAt);
      } else {
        await updatePlan(planId, groupId, { title, closesAt });
      }
      router.back();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : isReopen
            ? '정하기를 다시 열지 못했어요'
            : '정하기를 고치지 못했어요',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      scroll
      edges={['left', 'right', 'bottom']}
      footer={
        // 저장 실패는 제목이 틀린 게 아니므로 제목칸이 아니라 누른 버튼 위에 붙인다.
        <View className="gap-2">
          {error ? <Text className="text-xs text-brand-600">{error}</Text> : null}
          <Button
            label={isReopen ? '다시 열기' : '저장'}
            size="lg"
            loading={saving}
            disabled={(!isReopen && !title.trim()) || !dirty}
            onPress={() => void handleSave()}
          />
        </View>
      }
    >
      <Stack.Screen options={{ title: screenTitle }} />

      {/* 다시 열 때 물어볼 건 마감뿐이다. 제목은 그때 고칠 일이 아니다. */}
      {isReopen ? null : (
        <Field label="제목" value={title} onChangeText={setTitle} maxLength={60} />
      )}

      <View className="gap-2">
        <View>
          <Text className="text-sm font-semibold text-ink">정하기 마감</Text>
          <Text className="mt-0.5 text-xs leading-5 text-ink-subtle">
            {isReopen
              ? '마감 시각이 지나서, 언제까지 정할지 다시 정해 주세요.'
              : '이 시각이 되면 가장 많은 표를 받은 후보로 자동 확정돼요.'}
          </Text>
        </View>
        <DateTimeField value={closesAt} onChange={setClosesAt} minimumDate={new Date()} />
      </View>

      <Text className="text-xs leading-5 text-ink-subtle">
        {isReopen
          ? '올라온 후보와 표는 그대로 남아요. 취소하기 전 그대로 이어서 정하면 돼요.'
          : '올라온 후보와 표는 그대로 남아요. 종류는 바꿀 수 없어요.'}
      </Text>
    </Screen>
  );
}
