import { Ionicons } from '@expo/vector-icons';
import { addHours, addMinutes } from 'date-fns';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';

import { DateTimeField, snapUpToStep } from '@/components/DateTimeField';
import { Button, Field, Screen } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { usePlanStore } from '@/stores/planStore';
import type { PlanKind } from '@/types/database';

/** 후보 시각 하나가 차지하는 길이. 기간을 묻지 않으므로 DB 기본값과 같은 값으로 고정한다. */
const SEED_DURATION_MINUTES = 120;

// 언제가 맨 앞이다 — 태그라인("언제, 어디서 만날지")이자, 실제로 시각이 먼저 정해져야
// 어디서·뭐 먹을지가 따라온다.
const KINDS: { kind: PlanKind; emoji: string; label: string; placeholder: string }[] = [
  { kind: 'datetime', emoji: '🗓️', label: '언제', placeholder: '예) 이번 주 언제 볼까?' },
  { kind: 'place', emoji: '📍', label: '어디서', placeholder: '예) 금요일 저녁 어디서 만날까?' },
  { kind: 'menu', emoji: '🍜', label: '뭐 먹을까', placeholder: '예) 점심 뭐 먹지?' },
  { kind: 'activity', emoji: '🎳', label: '뭐 할까', placeholder: '예) 저녁 먹고 뭐 하지?' },
];

export default function NewPlanScreen() {
  const router = useRouter();
  const { id: groupId } = useLocalSearchParams<{ id: string }>();
  const createPlan = usePlanStore((state) => state.createPlan);
  const addOptions = usePlanStore((state) => state.addOptions);

  const [kind, setKind] = useState<PlanKind>('datetime');
  const [title, setTitle] = useState('');
  const [closesAt, setClosesAt] = useState(() => snapUpToStep(addHours(new Date(), 24)));

  // kind='datetime' 이면 후보 자체가 시간이라 만나는 시각을 따로 받지 않는다.
  const [hasMeetAt, setHasMeetAt] = useState(false);
  const [meetAt, setMeetAt] = useState(() => snapUpToStep(addHours(new Date(), 48)));

  // kind='datetime' 일 때 미리 담아 두는 후보 시각들.
  const [seedDates, setSeedDates] = useState<Date[]>([]);
  const [draftDate, setDraftDate] = useState(() => snapUpToStep(addHours(new Date(), 24)));
  // error 는 제목 Field 아래에 붙으므로 후보 쪽 경고는 따로 둔다.
  const [seedError, setSeedError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selected = KINDS.find((item) => item.kind === kind)!;
  const isDatetime = kind === 'datetime';

  const addSeedDate = () => {
    // options 의 유니크 인덱스는 장소에만 걸려 있어 같은 시각은 DB 가 안 막는다.
    if (seedDates.some((date) => date.getTime() === draftDate.getTime())) {
      setSeedError('이미 담은 시각이에요');
      return;
    }

    setSeedError(null);
    setSeedDates((prev) => [...prev, draftDate].sort((a, b) => a.getTime() - b.getTime()));
  };

  const handleCreate = async () => {
    setSaving(true);
    setError(null);
    try {
      const plan = await createPlan({
        groupId,
        title,
        kind,
        closesAt,
        // 만나는 길이는 묻지 않는다 — 스토어·DB 기본값 120분을 쓴다.
        meetAt: !isDatetime && hasMeetAt ? meetAt : null,
      });

      if (isDatetime && seedDates.length > 0) {
        // 후보 담기가 실패해도 정하기는 이미 만들어졌다. 여기서 멈추면 다시 눌러 중복 생성이 된다.
        // 투표 화면의 "아직 후보가 없어요" 가 그 자체로 안내가 되므로 그대로 넘어간다.
        await addOptions(
          plan.id,
          seedDates.map((startsAt) => ({
            planId: plan.id,
            title: formatDateTime(startsAt),
            startsAt,
            endsAt: addMinutes(startsAt, SEED_DURATION_MINUTES),
          })),
        ).catch(() => undefined);
      }

      // 만들자마자 후보를 더 올릴 수 있게 바로 투표 화면으로.
      router.replace({
        pathname: '/group/[id]/plan/[planId]',
        params: { id: groupId, planId: plan.id },
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '정하기를 만들지 못했어요');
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
          label="정하기 시작"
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

      {isDatetime ? (
        <View className="gap-2">
          <View className="flex-row items-center gap-1.5">
            <Text className="text-sm font-semibold text-ink">후보 날짜</Text>
            {seedDates.length > 0 ? (
              <Text className="text-xs font-semibold text-brand-600">{seedDates.length}개</Text>
            ) : null}
          </View>

          {seedDates.map((date) => (
            <View
              key={date.getTime()}
              className="h-12 flex-row items-center gap-2 rounded-xl border border-surface-border bg-surface px-4"
            >
              <Ionicons name="time-outline" size={17} color="#9CA3AF" />
              <Text className="flex-1 text-base text-ink" numberOfLines={1}>
                {formatDateTime(date)}
              </Text>
              <Pressable
                onPress={() => setSeedDates((prev) => prev.filter((item) => item !== date))}
                accessibilityRole="button"
                accessibilityLabel={`${formatDateTime(date)} 빼기`}
                hitSlop={14}
              >
                <Ionicons name="close" size={17} color="#9CA3AF" />
              </Pressable>
            </View>
          ))}

          <DateTimeField
            label={seedDates.length === 0 ? '언제가 좋을까요?' : '더 담기'}
            value={draftDate}
            onChange={setDraftDate}
            minimumDate={new Date()}
          />
          <Button label="후보로 담기" variant="secondary" onPress={addSeedDate} />

          {seedError ? (
            <Text className="text-xs text-brand-600">{seedError}</Text>
          ) : (
            <Text className="text-xs leading-5 text-ink-subtle">
              미리 담아 두면 만들자마자 투표가 시작돼요. 나중에 더 올려도 돼요.
            </Text>
          )}
        </View>
      ) : null}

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

      {/* 마감은 기본값으로 두고 지나가는 경우가 대부분이라 본론 뒤에 놓는다. */}
      <DateTimeField
        label="정하기 마감"
        value={closesAt}
        onChange={setClosesAt}
        minimumDate={new Date()}
        hint="이 시각이 되면 가장 많은 표를 받은 후보로 자동 확정돼요"
      />
    </Screen>
  );
}
