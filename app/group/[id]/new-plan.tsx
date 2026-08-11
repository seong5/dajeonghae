import { addHours } from 'date-fns';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';

import { DateTimeField } from '@/components/DateTimeField';
import { Button, Field, Screen } from '@/components/ui';
import { usePlanStore } from '@/stores/planStore';
import type { PlanKind } from '@/types/database';

const KINDS: { kind: PlanKind; emoji: string; label: string; placeholder: string }[] = [
  { kind: 'place', emoji: '📍', label: '어디서', placeholder: '예) 금요일 저녁 어디서 만날까?' },
  { kind: 'menu', emoji: '🍜', label: '뭐 먹을까', placeholder: '예) 점심 뭐 먹지?' },
  { kind: 'activity', emoji: '🎳', label: '뭐 할까', placeholder: '예) 저녁 먹고 뭐 하지?' },
  { kind: 'datetime', emoji: '🗓️', label: '언제', placeholder: '예) 이번 주 언제 볼까?' },
];

const DURATIONS = [60, 120, 180, 240];

export default function NewPlanScreen() {
  const router = useRouter();
  const { id: groupId } = useLocalSearchParams<{ id: string }>();
  const createPlan = usePlanStore((state) => state.createPlan);

  const [kind, setKind] = useState<PlanKind>('place');
  const [title, setTitle] = useState('');
  const [closesAt, setClosesAt] = useState(() => addHours(new Date(), 24));

  // kind='datetime' 이면 후보 자체가 시간이라 따로 받을 필요가 없다.
  const [hasMeetAt, setHasMeetAt] = useState(false);
  const [meetAt, setMeetAt] = useState(() => addHours(new Date(), 48));
  const [durationMinutes, setDurationMinutes] = useState(120);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selected = KINDS.find((item) => item.kind === kind)!;
  const isDatetime = kind === 'datetime';

  const handleCreate = async () => {
    setSaving(true);
    setError(null);
    try {
      const plan = await createPlan({
        groupId,
        title,
        kind,
        closesAt,
        meetAt: !isDatetime && hasMeetAt ? meetAt : null,
        durationMinutes,
      });

      // 만들자마자 후보를 올릴 수 있게 바로 투표 화면으로.
      router.replace({
        pathname: '/group/[id]/plan/[planId]',
        params: { id: groupId, planId: plan.id },
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '투표를 만들지 못했어요');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      scroll
      edges={['left', 'right', 'bottom']}
      footer={
        <Button
          label="만들기"
          size="lg"
          loading={saving}
          disabled={!title.trim()}
          onPress={() => void handleCreate()}
        />
      }
    >
      <View className="gap-2">
        <Text className="text-sm font-semibold text-ink">무엇을 정할까요?</Text>
        <View className="flex-row flex-wrap gap-2">
          {KINDS.map((item) => {
            const active = item.kind === kind;
            return (
              <Pressable
                key={item.kind}
                onPress={() => setKind(item.kind)}
                className={`flex-row items-center gap-1.5 rounded-xl border px-3 py-2.5 ${
                  active
                    ? 'border-brand-400 bg-brand-50'
                    : 'border-surface-border bg-surface active:bg-surface-sunken'
                }`}
              >
                <Text>{item.emoji}</Text>
                <Text
                  className={`text-sm font-semibold ${active ? 'text-brand-700' : 'text-ink-muted'}`}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Field
        label="제목"
        value={title}
        onChangeText={setTitle}
        placeholder={selected.placeholder}
        maxLength={60}
        error={error}
      />

      <DateTimeField
        label="투표 마감"
        value={closesAt}
        onChange={setClosesAt}
        minimumDate={new Date()}
        hint="이 시각이 되면 가장 많은 표를 받은 후보로 자동 확정돼요"
      />

      {!isDatetime ? (
        <View className="gap-3 rounded-2xl border border-surface-border bg-surface p-4">
          <View className="flex-row items-center justify-between">
            <View className="flex-1 pr-3">
              <Text className="text-sm font-semibold text-ink">만나는 시각도 정해 둘까요?</Text>
              <Text className="mt-0.5 text-xs leading-5 text-ink-subtle">
                켜 두면 확정될 때 캘린더에 일정이 자동으로 생겨요.
              </Text>
            </View>
            <Switch
              value={hasMeetAt}
              onValueChange={setHasMeetAt}
              trackColor={{ true: '#FFA189', false: '#E5E7EB' }}
              thumbColor={hasMeetAt ? '#F4603C' : '#FFFFFF'}
            />
          </View>

          {hasMeetAt ? (
            <DateTimeField label="만나는 시각" value={meetAt} onChange={setMeetAt} />
          ) : null}
        </View>
      ) : null}

      {isDatetime || hasMeetAt ? (
        <View className="gap-2">
          <Text className="text-sm font-semibold text-ink">얼마나 만날까요?</Text>
          <View className="flex-row gap-2">
            {DURATIONS.map((minutes) => {
              const active = minutes === durationMinutes;
              return (
                <Pressable
                  key={minutes}
                  onPress={() => setDurationMinutes(minutes)}
                  className={`flex-1 items-center rounded-xl border py-2.5 ${
                    active
                      ? 'border-brand-400 bg-brand-50'
                      : 'border-surface-border bg-surface active:bg-surface-sunken'
                  }`}
                >
                  <Text
                    className={`text-sm font-semibold ${
                      active ? 'text-brand-700' : 'text-ink-muted'
                    }`}
                  >
                    {minutes / 60}시간
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
    </Screen>
  );
}
