import { Ionicons } from '@expo/vector-icons';
import { addHours } from 'date-fns';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { DateTimeField } from '@/components/DateTimeField';
import { Button, Card, Field, Screen } from '@/components/ui';
import { formatRange } from '@/lib/format';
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

  const [startsAt, setStartsAt] = useState(() => addHours(new Date(), 1));
  const [endsAt, setEndsAt] = useState(() => addHours(new Date(), 3));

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

  return (
    <Screen
      scroll
      edges={['left', 'right', 'bottom']}
      footer={
        <Button
          label="추가하기"
          size="lg"
          loading={saving}
          disabled={!title.trim() || invalidRange}
          onPress={() => void handleCreate()}
        />
      }
    >
      <Field
        label="일정 이름"
        value={title}
        onChangeText={setTitle}
        placeholder="예) 지수랑 저녁"
        maxLength={60}
        autoFocus
        error={error}
      />

      <View className="gap-2">
        <Text className="text-sm font-semibold text-ink">누구의 일정인가요?</Text>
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

      <DateTimeField label="시작" value={startsAt} onChange={setStartsAt} />
      <DateTimeField
        label="끝"
        value={endsAt}
        onChange={setEndsAt}
        hint={invalidRange ? '끝나는 시각이 시작보다 빨라요' : undefined}
      />

      {conflicts.length > 0 ? (
        <Card>
          <View className="gap-2">
            <View className="flex-row items-center gap-2">
              <Ionicons name="alert-circle" size={18} color="#DF4522" />
              <Text className="text-sm font-semibold text-brand-600">
                이 시간에 이미 {conflicts.length}개 일정이 있어요
              </Text>
            </View>
            {conflicts.slice(0, 3).map((event) => (
              <Text key={event.id} className="text-xs leading-5 text-ink-subtle">
                · {event.title} — {formatRange(event.starts_at, event.ends_at)}
              </Text>
            ))}
          </View>
        </Card>
      ) : null}

      <Field
        label="장소 (선택)"
        value={locationName}
        onChangeText={setLocationName}
        placeholder="예) 성수역 3번 출구"
      />

      <Field
        label="메모 (선택)"
        value={memo}
        onChangeText={setMemo}
        placeholder="기억해 둘 것이 있다면"
        maxLength={500}
        multiline
      />
    </Screen>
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
      className={`rounded-xl border px-3 py-2.5 ${
        active
          ? 'border-brand-400 bg-brand-50'
          : 'border-surface-border bg-surface active:bg-surface-sunken'
      }`}
    >
      <Text className={`text-sm font-semibold ${active ? 'text-brand-700' : 'text-ink-muted'}`}>
        {label}
      </Text>
    </Pressable>
  );
}
