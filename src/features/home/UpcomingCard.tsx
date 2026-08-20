import { Pressable, Text, View } from 'react-native';

import { DateBlock } from '@/components/DateBlock';
import { formatDDay, formatTime } from '@/lib/format';
import type { UpcomingEvent } from '@/stores/eventStore';

/**
 * 다음 약속 한 장.
 *
 * 앱을 여는 가장 흔한 이유가 "언제 어디였지?" 라 맨 위에 섭니다. 확정 상세의 날짜 카드와
 * 같은 DateBlock 을 써서 두 화면이 같은 약속을 같은 모양으로 말하게 합니다.
 */
export function UpcomingCard({ event, onPress }: { event: UpcomingEvent; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="flex-row items-center gap-3.5 rounded-2xl border border-accent-300 bg-surface p-4 active:opacity-70"
    >
      <DateBlock value={event.starts_at} />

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

/** 약속이 없어도 자리는 남긴다 — 섹션이 통째로 사라지면 화면이 매번 다른 모양이 된다. */
export function NoUpcoming() {
  return (
    <View className="items-center gap-2 rounded-2xl border border-dashed border-surface-border bg-surface px-4 py-[22px]">
      <Text className="text-[15px] font-bold text-ink-muted">잡힌 약속이 없어요</Text>
      <Text className="text-[13px] text-ink-subtle">정해지면 여기에 올라와요</Text>
    </View>
  );
}
