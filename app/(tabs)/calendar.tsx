import { Ionicons } from '@expo/vector-icons';
import { addMonths, format, isSameDay } from 'date-fns';
import { ko } from 'date-fns/locale';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Badge, Card, EmptyState, Loading, Screen } from '@/components/ui';
import { formatDayLabel, formatRange, toDate } from '@/lib/format';
import { useEventStore } from '@/stores/eventStore';
import type { CalendarEvent } from '@/types/database';

export default function CalendarScreen() {
  const router = useRouter();
  const events = useEventStore((state) => state.events);
  const loading = useEventStore((state) => state.loading);
  const fetchMonth = useEventStore((state) => state.fetchMonth);

  const [month, setMonth] = useState(() => new Date());

  useFocusEffect(
    useCallback(() => {
      void fetchMonth(month);
    }, [fetchMonth, month]),
  );

  const days = useMemo(() => groupByDay(events), [events]);
  const conflicting = useMemo(() => findOverlaps(events), [events]);

  return (
    <Screen edges={['left', 'right']}>
      <View className="flex-row items-center justify-between pb-3 pt-2">
        <Pressable
          onPress={() => setMonth((current) => addMonths(current, -1))}
          hitSlop={12}
          accessibilityLabel="지난 달"
        >
          <Ionicons name="chevron-back" size={22} color="#6B7280" />
        </Pressable>

        <Text className="text-lg font-bold text-ink">
          {format(month, 'yyyy년 M월', { locale: ko })}
        </Text>

        <Pressable
          onPress={() => setMonth((current) => addMonths(current, 1))}
          hitSlop={12}
          accessibilityLabel="다음 달"
        >
          <Ionicons name="chevron-forward" size={22} color="#6B7280" />
        </Pressable>
      </View>

      {loading && events.length === 0 ? (
        <Loading />
      ) : days.length === 0 ? (
        <EmptyState
          emoji="🗓️"
          title="이 달엔 아직 일정이 없어요"
          description={'투표로 정해진 약속은 자동으로 여기에 들어와요.\n직접 추가할 수도 있어요.'}
        />
      ) : (
        <ScrollView contentContainerClassName="gap-5 pb-28" showsVerticalScrollIndicator={false}>
          {days.map(({ day, items }) => (
            <View key={day.toISOString()} className="gap-2">
              <Text className="text-sm font-bold text-ink-muted">{formatDayLabel(day)}</Text>
              {items.map((event) => (
                <EventCard
                  key={event.id}
                  event={event}
                  conflicting={conflicting.has(event.id)}
                />
              ))}
            </View>
          ))}
        </ScrollView>
      )}

      <View className="absolute bottom-6 right-5">
        <Pressable
          onPress={() => router.push('/event/new')}
          accessibilityLabel="일정 추가"
          className="h-14 w-14 items-center justify-center rounded-full bg-brand-500 active:bg-brand-600"
        >
          <Ionicons name="add" size={26} color="#FFFFFF" />
        </Pressable>
      </View>
    </Screen>
  );
}

function EventCard({ event, conflicting }: { event: CalendarEvent; conflicting: boolean }) {
  const fromDecision = event.source === 'decision';

  return (
    <Card highlighted={fromDecision}>
      <View className="gap-1.5">
        <View className="flex-row items-center gap-1.5">
          <Text className="flex-1 text-base font-semibold text-ink" numberOfLines={1}>
            {event.title}
          </Text>
          {fromDecision ? <Badge label="투표로 확정" tone="accent" /> : null}
          {event.group_id === null ? <Badge label="개인" tone="neutral" /> : null}
        </View>

        <Text className="text-sm text-ink-muted">
          {formatRange(event.starts_at, event.ends_at)}
        </Text>

        {event.location_name ? (
          <View className="flex-row items-center gap-1">
            <Ionicons name="location-outline" size={13} color="#9CA3AF" />
            <Text className="flex-1 text-xs text-ink-subtle" numberOfLines={1}>
              {event.location_name}
            </Text>
          </View>
        ) : null}

        {conflicting ? (
          <View className="mt-1 flex-row items-center gap-1">
            <Ionicons name="alert-circle-outline" size={14} color="#DF4522" />
            <Text className="text-xs font-semibold text-brand-600">
              같은 시간에 다른 일정이 있어요
            </Text>
          </View>
        ) : null}
      </View>
    </Card>
  );
}

function groupByDay(events: CalendarEvent[]): { day: Date; items: CalendarEvent[] }[] {
  const groups: { day: Date; items: CalendarEvent[] }[] = [];

  for (const event of events) {
    const day = toDate(event.starts_at);
    const last = groups[groups.length - 1];

    if (last && isSameDay(last.day, day)) {
      last.items.push(event);
    } else {
      groups.push({ day, items: [event] });
    }
  }

  return groups;
}

/**
 * 겹치는 일정 찾기. 목록이 시작 시각순이라 한 번만 훑으면 된다.
 * (다음 일정의 시작이 앞선 일정들의 최대 종료보다 이르면 겹친 것)
 */
function findOverlaps(events: CalendarEvent[]): Set<string> {
  const overlapping = new Set<string>();
  const starts = events.map((event) => toDate(event.starts_at).getTime());
  const ends = events.map((event) => toDate(event.ends_at).getTime());

  for (let i = 0; i < events.length; i += 1) {
    for (let j = i + 1; j < events.length; j += 1) {
      // 시작 시각순이라 뒤 일정이 앞 일정이 끝난 뒤에 시작하면 그 뒤는 볼 것도 없다.
      if (starts[j] >= ends[i]) break;
      overlapping.add(events[i].id);
      overlapping.add(events[j].id);
    }
  }

  return overlapping;
}
