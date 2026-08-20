import { Text, View } from 'react-native';

import { formatDayNumber, formatMonthLabel, formatWeekday } from '@/lib/format';

/**
 * 날짜를 세로로 세운 블록 — 8월 / 22 / 토 + 오른쪽 세로선.
 *
 * 확정 상세(MeetAtCard)와 홈의 다가오는 약속이 같은 모양을 씁니다. 둘 다 "민트 테두리
 * 카드 왼쪽에 선 날짜" 라, 따로 두면 언젠가 크기나 색이 어긋납니다.
 */
export function DateBlock({ value }: { value: string | Date }) {
  return (
    <>
      <View className="w-11 items-center">
        <Text className="text-[11px] font-bold text-accent-800">{formatMonthLabel(value)}</Text>
        <Text className="text-[22px] font-extrabold leading-[26px] text-accent-800">
          {formatDayNumber(value)}
        </Text>
        <Text className="text-[11px] text-accent-800">{formatWeekday(value)}</Text>
      </View>

      <View className="h-[42px] w-px bg-accent-300" />
    </>
  );
}
