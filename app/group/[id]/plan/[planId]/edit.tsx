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
// ============================================================

export default function EditPlanScreen() {
  const router = useRouter();
  const { id: groupId, planId } = useLocalSearchParams<{ id: string; planId: string }>();

  const detail = usePlanStore((state) => state.detailByPlan[planId]);
  const updatePlan = usePlanStore((state) => state.updatePlan);

  const plan = detail?.plan;

  const [title, setTitle] = useState(plan?.title ?? '');
  const [closesAt, setClosesAt] = useState(() =>
    plan ? snapUpToStep(toDate(plan.closes_at)) : snapUpToStep(new Date()),
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!plan) {
    return (
      <Screen>
        <Stack.Screen options={{ title: '정하기 고치기' }} />
        <Loading />
      </Screen>
    );
  }

  const dirty =
    title.trim() !== plan.title || closesAt.getTime() !== toDate(plan.closes_at).getTime();

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await updatePlan(planId, groupId, { title, closesAt });
      router.back();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '정하기를 고치지 못했어요');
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
            label="저장"
            size="lg"
            loading={saving}
            disabled={!title.trim() || !dirty}
            onPress={() => void handleSave()}
          />
        </View>
      }
    >
      <Stack.Screen options={{ title: '정하기 고치기' }} />

      <Field label="제목" value={title} onChangeText={setTitle} maxLength={60} />

      <View className="gap-2">
        <View>
          <Text className="text-sm font-semibold text-ink">정하기 마감</Text>
          <Text className="mt-0.5 text-xs leading-5 text-ink-subtle">
            이 시각이 되면 가장 많은 표를 받은 후보로 자동 확정돼요.
          </Text>
        </View>
        <DateTimeField value={closesAt} onChange={setClosesAt} minimumDate={new Date()} />
      </View>

      <Text className="text-xs leading-5 text-ink-subtle">
        올라온 후보와 표는 그대로 남아요. 종류는 바꿀 수 없어요.
      </Text>
    </Screen>
  );
}
