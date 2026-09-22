import { Ionicons } from '@expo/vector-icons';
import { addHours } from 'date-fns';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { DateTimeField, snapUpToStep } from '@/components/DateTimeField';
import { Button, Field, Screen } from '@/components/ui';
import { formatEventWhen } from '@/lib/format';
import { useEventStore } from '@/stores/eventStore';
import { useGroupStore } from '@/stores/groupStore';
import type { CalendarEvent } from '@/types/database';

export default function NewEventScreen() {
  const router = useRouter();
  const groups = useGroupStore((state) => state.groups);
  const createEvent = useEventStore((state) => state.createEvent);
  const findConflicts = useEventStore((state) => state.findConflicts);

  const [title, setTitle] = useState('');
  const [locationName, setLocationName] = useState('');
  const [memo, setMemo] = useState('');
  const [groupId, setGroupId] = useState<string | null>(null);

  const [startsAt, setStartsAt] = useState(() => snapUpToStep(addHours(new Date(), 1)));
  const [endsAt, setEndsAt] = useState(() => snapUpToStep(addHours(new Date(), 3)));

  const [conflicts, setConflicts] = useState<CalendarEvent[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const invalidRange = endsAt <= startsAt;

  // 시간을 고칠 때마다 내 캘린더에서 겹치는 일정을 찾아 보여 준다.
  useEffect(() => {
    if (invalidRange) {
      setConflicts([]);
      return;
    }

    let cancelled = false;
    void findConflicts(startsAt, endsAt).then((found) => {
      if (!cancelled) setConflicts(found);
    });

    return () => {
      cancelled = true;
    };
  }, [startsAt, endsAt, invalidRange, findConflicts]);

  const handleCreate = async () => {
    setSaving(true);
    setError(null);
    try {
      await createEvent({
        title,
        startsAt,
        endsAt,
        groupId,
        memo,
        locationName,
      });
      router.back();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '일정을 만들지 못했어요');
    } finally {
      setSaving(false);
    }
  };

  const hasConflict = conflicts.length > 0;

  return (
    <Screen
      scroll
      edges={['left', 'right', 'bottom']}
      footer={
        <Button
          // 겹치는데도 등록하는 건 사용자의 선택이다. 버튼이 그걸 인정해 준다.
          label={hasConflict ? '그래도 등록하기' : '등록하기'}
          size="lg"
          loading={saving}
          disabled={!title.trim() || invalidRange}
          onPress={() => void handleCreate()}
        />
      }
    >
      <Field
        label="제목"
        value={title}
        onChangeText={setTitle}
        placeholder="예) 지수랑 저녁"
        maxLength={60}
        autoFocus
        error={error}
      />

      <View className="gap-2.5">
        <Text className="text-sm font-semibold text-ink">어디에 넣을까요?</Text>
        <View className="flex-row flex-wrap gap-2">
          <GroupChip label="나만 보기" active={groupId === null} onPress={() => setGroupId(null)} />
          {groups.map((group) => (
            <GroupChip
              key={group.id}
              label={group.name}
              active={groupId === group.id}
              onPress={() => setGroupId(group.id)}
            />
          ))}
        </View>
      </View>

      <View className="flex-row gap-2.5">
        <View className="flex-1">
          <DateTimeField label="시작" value={startsAt} onChange={setStartsAt} compact />
        </View>
        <View className="flex-1">
          <DateTimeField
            label="종료"
            value={endsAt}
            onChange={setEndsAt}
            compact
            hint={invalidRange ? '끝나는 시각이 시작보다 빨라요' : undefined}
          />
        </View>
      </View>

      {hasConflict ? <ConflictCard conflicts={conflicts} /> : null}

      <Field
        label="장소 (선택)"
        value={locationName}
        onChangeText={setLocationName}
        placeholder="어디서 만나요?"
      />

      <Field
        label="메모 (선택)"
        value={memo}
        onChangeText={setMemo}
        placeholder="기억할 것이 있다면"
        maxLength={500}
        multiline
        style={{ height: 88, textAlignVertical: 'top' }}
      />
    </Screen>
  );
}

/**
 * 겹침 경고.
 * 후보 추가 화면(add-option)의 경고 카드와 같은 모양이어야 한다 (design.md §6.3-d).
 * 막지 않고 "그래도 등록할 수 있다" 는 걸 분명히 말해 준다.
 */
function ConflictCard({ conflicts }: { conflicts: CalendarEvent[] }) {
  const groups = useGroupStore((state) => state.groups);

  return (
    <View className="gap-3 rounded-2xl border border-brand-200 bg-brand-100 p-4">
      <View className="flex-row items-center gap-2">
        <Ionicons name="alert-circle-outline" size={18} color="#932E19" />
        <Text className="text-[15px] font-bold text-brand-800">
          이 시간에 다른 일정이 있어요
        </Text>
      </View>

      {conflicts.slice(0, 3).map((event) => {
        const groupName = groups.find((group) => group.id === event.group_id)?.name;
        // 「투표로」가 아니라 「정하기로」다 — events.source 는 manual/decision 둘뿐이라
        // 확정 경로 셋(최다득표 · 싫어요 최소 · 방장의 동점 선택) 중 어느 것이었는지
        // 알 수 없다. 셋 중 둘은 투표가 아니다.
        const origin = event.source === 'decision' ? '정하기로 확정' : '직접 등록';

        return (
          <View key={event.id} className="gap-1 rounded-xl bg-brand-50 px-3.5 py-3">
            <Text className="text-[13px] font-semibold text-brand-700">
              {formatEventWhen(event.starts_at, event.ends_at, event.source)}
            </Text>
            <Text className="text-[15px] font-bold text-ink" numberOfLines={1}>
              {event.title}
            </Text>
            <Text className="text-xs text-brand-700">
              {groupName ? `${groupName} · ${origin}` : origin}
            </Text>
          </View>
        );
      })}

      {conflicts.length > 3 ? (
        <Text className="text-xs text-brand-800">외 {conflicts.length - 3}개가 더 있어요</Text>
      ) : null}

      <Text className="text-[13px] leading-5 text-brand-800">
        그래도 등록할 수 있어요. 캘린더에 나란히 표시돼요.
      </Text>
    </View>
  );
}

function GroupChip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      // h-10 은 40px 라 최소 터치 영역(44)에 4px 모자란다.
      hitSlop={{ top: 2, bottom: 2 }}
      className={`h-10 justify-center rounded-full border px-4 ${
        active
          ? 'border-brand-500 bg-brand-500'
          : 'border-surface-border bg-surface active:bg-surface-sunken'
      }`}
    >
      <Text className={`text-sm font-semibold ${active ? 'text-white' : 'text-ink-muted'}`}>
        {label}
      </Text>
    </Pressable>
  );
}
