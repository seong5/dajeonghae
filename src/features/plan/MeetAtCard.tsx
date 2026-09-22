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
        // 34 + 5×2 = 44 (HIG 최소). 칩 모양을 지키려고 높이 대신 hitSlop 으로 채운다.
        hitSlop={5}
        className="h-[34px] flex-row items-center gap-1.5 rounded-xl bg-accent-100 px-3 active:opacity-70"
      >
        <Ionicons name="calendar-outline" size={14} color="#0E6B58" />
        {/* 「열기」는 목적어가 없었다 — 이 화면의 버튼 셋(길찾기·공유하기·열기) 중
            혼자만 무엇을 하는지 말하지 않았고, 정작 accessibilityLabel 에는
            「캘린더에서 보기」라고 적혀 있어 보는 사람만 못한 문구를 받고 있었다. */}
        <Text className="text-[13px] font-semibold text-accent-800">캘린더</Text>
      </Pressable>
    </View>
  );
}
