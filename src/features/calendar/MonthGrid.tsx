import {
  addDays,
  eachDayOfInterval,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { Pressable, Text, View } from 'react-native';

import type { CalendarEvent } from '@/types/database';

// ============================================================
// 월 그리드.
//
// react-native-calendars 를 쓰지 않고 직접 그린다. 이 프로젝트는 모든 색이
// tailwind.config.js 토큰이라 라이브러리 테마를 브랜드 팔레트에 맞춰 비트는 것이
// 오히려 손이 많이 가고, 필요한 것도 월 그리드 하나뿐이다.
// ============================================================

/** 6주 42칸 고정. 달마다 5주·6주로 바뀌면 그리드 높이가 변해 아래 리스트가 출렁인다. */
const WEEKS = 6;
const DAYS_IN_WEEK = 7;

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;

/** 그리드에서 쓰는 날짜 키. eventsByDay 의 키와 같아야 한다. */
export function dayKey(value: Date): string {
  return format(value, 'yyyy-MM-dd');
}

interface MonthGridProps {
  month: Date;
  selected: Date;
  onSelect: (day: Date) => void;
  /** dayKey(날짜) → 그 날 일정들 */
  eventsByDay: Map<string, CalendarEvent[]>;
}

export function MonthGrid({ month, selected, onSelect, eventsByDay }: MonthGridProps) {
  // 그 달 1일이 속한 주의 일요일부터 42칸.
  const first = startOfWeek(startOfMonth(month), { weekStartsOn: 0 });
  const days = eachDayOfInterval({
    start: first,
    end: addDays(first, WEEKS * DAYS_IN_WEEK - 1),
  });

  return (
    <View className="gap-1 pb-2 pt-3">
      <View className="flex-row">
        {WEEKDAYS.map((label, index) => (
          <View key={label} className="flex-1 items-center">
            <Text
              className={`text-xs ${
                index === 0 ? 'text-brand-500' : index === 6 ? 'text-ink-muted' : 'text-ink-subtle'
              }`}
            >
              {label}
            </Text>
          </View>
        ))}
      </View>

      {Array.from({ length: WEEKS }, (_, week) => (
        <View key={week} className="flex-row">
          {days.slice(week * DAYS_IN_WEEK, (week + 1) * DAYS_IN_WEEK).map((day) => (
            <DayCell
              key={day.toISOString()}
              day={day}
              inMonth={isSameMonth(day, month)}
              selected={isSameDay(day, selected)}
              today={isToday(day)}
              events={eventsByDay.get(dayKey(day)) ?? []}
              onPress={() => onSelect(day)}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

function DayCell({
  day,
  inMonth,
  selected,
  today,
  events,
  onPress,
}: {
  day: Date;
  inMonth: boolean;
  selected: boolean;
  today: boolean;
  events: CalendarEvent[];
  onPress: () => void;
}) {
  // 점은 종류별로 하나씩만. 칸이 좁아 개수만큼 늘리면 뭉개진다.
  const hasDecision = events.some((event) => event.source === 'decision');
  const hasManual = events.some((event) => event.source !== 'decision');

  const textColor = selected
    ? 'text-white'
    : today
      ? 'text-brand-600'
      : inMonth
        ? 'text-ink'
        : 'text-ink-subtle';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={format(day, 'M월 d일')}
      className="flex-1 items-center py-1"
    >
      <View
        className={`h-9 w-9 items-center justify-center rounded-full ${
          selected ? 'bg-brand-500' : ''
        }`}
      >
        <Text className={`text-[15px] ${today || selected ? 'font-bold' : ''} ${textColor}`}>
          {day.getDate()}
        </Text>
      </View>

      <View className="h-1.5 flex-row items-center gap-0.5">
        {hasDecision ? (
          <View
            className={`h-1 w-1 rounded-full ${selected ? 'bg-brand-200' : 'bg-accent-500'}`}
          />
        ) : null}
        {hasManual ? (
          <View
            className={`h-1 w-1 rounded-full ${selected ? 'bg-brand-200' : 'bg-ink-subtle'}`}
          />
        ) : null}
      </View>
    </Pressable>
  );
}
