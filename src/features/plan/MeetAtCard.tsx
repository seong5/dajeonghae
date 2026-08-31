import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import { DateBlock } from '@/components/DateBlock';
import { formatTime } from '@/lib/format';

/**
 * 확정된 약속이 언제인지.
 *
 * 확정되면 서버(confirm_plan_option)가 events 행을 만들어 둡니다. 그래서 「캘린더에 넣어
 * 뒀어요」는 안내가 아니라 사실이고, 「열기」가 그 날짜의 캘린더로 데려갑니다.
 */
export function MeetAtCard({ meetAt, onOpen }: { meetAt: string; onOpen: () => void }) {
  return (
    <View className="flex-row items-center gap-3.5 rounded-2xl border border-accent-300 bg-surface px-4 py-4">
      <DateBlock value={meetAt} />

      <View className="flex-1 gap-1">
        <Text className="text-base font-bold text-ink">{formatTime(meetAt)}</Text>
        <Text className="text-[12.5px] text-accent-800">캘린더에 넣어 뒀어요</Text>
      </View>

      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel="캘린더에서 보기"
        className="h-[34px] flex-row items-center gap-1.5 rounded-xl bg-accent-100 px-3 active:opacity-70"
      >
        <Ionicons name="calendar-outline" size={14} color="#0E6B58" />
        <Text className="text-[13px] font-semibold text-accent-800">열기</Text>
      </Pressable>
    </View>
  );
}
