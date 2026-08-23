import { Pressable, Text, View } from 'react-native';

import { formatDDay, formatMonthDay, formatTime, formatWeekdayLong } from '@/lib/format';
import type { UpcomingEvent } from '@/stores/eventStore';

/**
 * 다음 약속 한 장.
 *
 * 앱을 여는 가장 흔한 이유가 "언제 어디였지?" 라 맨 위에 섭니다. 날짜는 「8월 23일 /
 * 일요일」 두 줄입니다 — 그룹 약속은 "며칠이냐" 보다 "무슨 요일이냐" 로 기억되는 일이
 * 많아, 요일을 한 글자로 줄이지 않고 온전히 적습니다.
 *
 * 확정 상세의 `DateBlock`(8월 / 23 / 일)과 일부러 다릅니다. 그쪽은 티켓처럼 날짜 하나를
 * 크게 세우는 자리고, 여기는 여러 약속을 위아래로 훑는 자리입니다.
 */
export function UpcomingCard({
  event,
  hint,
  onPress,
}: {
  event: UpcomingEvent;
  /** 눌렀을 때 어디로 가는지 — 확정 화면인지 캘린더인지는 눈으로 안 보인다. */
  hint?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityHint={hint}
      className="flex-row items-center gap-3.5 rounded-2xl border border-accent-300 bg-surface p-4 active:opacity-70"
    >
      <View className="w-[68px]">
        <Text className="text-[15px] font-extrabold text-accent-800">
          {formatMonthDay(event.starts_at)}
        </Text>
        <Text className="text-[13px] font-semibold text-accent-700">
          {formatWeekdayLong(event.starts_at)}
        </Text>
      </View>

      <View className="h-10 w-px bg-accent-300" />

      <View className="flex-1 gap-[3px]">
        <Text className="text-[15.5px] font-bold text-ink" numberOfLines={1}>
          {event.title}
        </Text>
        <Text className="text-xs text-ink-muted" numberOfLines={1}>
          {/* group_id 가 null 인 개인 일정도 여기 올라온다. 그때는 그룹 자리에 「내 일정」. */}
          {event.group?.name ?? '내 일정'} · {formatTime(event.starts_at)}
        </Text>
      </View>

      <Text className="text-xs font-semibold text-accent-800">{formatDDay(event.starts_at)}</Text>
    </Pressable>
  );
}

/**
 * 둘째 약속부터의 한 줄.
 *
 * 큰 카드를 두 장 겹치면 "다음 하나" 라는 첫 카드의 뜻이 흐려집니다. 날짜 칸은 큰 카드와
 * **같은 68px** 이라 두 카드의 제목이 같은 세로선에서 시작하고, D 배지도 같은 오른쪽 끝에
 * 섭니다 — 눈이 그 두 열만 따라가면 됩니다. 임박한 것만 민트고 나머지는 무게를 뺍니다.
 */
export function UpcomingRow({
  event,
  hint,
  onPress,
}: {
  event: UpcomingEvent;
  hint?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityHint={hint}
      className="flex-row items-center gap-3.5 rounded-2xl border border-surface-border bg-surface px-4 py-[11px] active:opacity-70"
    >
      <View className="w-[68px]">
        <Text className="text-[13.5px] font-bold text-ink-muted">
          {formatMonthDay(event.starts_at)}
        </Text>
        <Text className="text-xs text-ink-subtle">{formatWeekdayLong(event.starts_at)}</Text>
      </View>

      <View className="h-8 w-px bg-surface-border" />

      {/* 제목은 제 폭을 그대로 쓰고 남는 자리를 부제(flex-1, basis 0)가 받는다 — 그래서
          좁아지면 그룹·시각이 먼저 줄어든다. 어느 약속인지가 어느 그룹 것인지보다 먼저다.
          다만 제목이 아주 길면 행을 통째로 밀어내므로 절반 조금 넘는 선에서 끊는다. */}
      <Text className="max-w-[46%] text-[14.5px] font-semibold text-ink" numberOfLines={1}>
        {event.title}
      </Text>
      <Text className="flex-1 text-[11.5px] text-ink-subtle" numberOfLines={1}>
        {event.group?.name ?? '내 일정'} · {formatTime(event.starts_at)}
      </Text>

      <Text className="text-xs font-semibold text-ink-subtle">{formatDDay(event.starts_at)}</Text>
    </Pressable>
  );
}

/** 약속이 없어도 자리는 남긴다 — 섹션이 통째로 사라지면 화면이 매번 다른 모양이 된다. */
export function NoUpcoming() {
  return (
    <View className="items-center gap-2 rounded-2xl border border-dashed border-surface-border bg-surface px-4 py-[22px]">
      <Text className="text-[15px] font-bold text-ink-muted">잡힌 약속이 없어요</Text>
      <Text className="text-[13px] text-ink-subtle">정해지면 여기에 올라와요</Text>
    </View>
  );
}
