import { Text, View } from 'react-native';

import { formatDayNumber, formatMonthLabel, formatWeekday } from '@/lib/format';

/**
 * 날짜를 세로로 세운 블록 — 8월 / 22 / 토 + 오른쪽 세로선.
 *
 * 확정 상세(MeetAtCard)가 씁니다. 날짜 하나를 티켓처럼 크게 세우는 자리입니다.
 * 홈의 「곧 만나요」는 여러 약속을 위아래로 훑는 자리라 「8월 23일 / 일요일」 두 줄을
 * 따로 씁니다 (features/home/UpcomingCard.tsx).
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
