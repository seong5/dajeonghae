import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';

/**
 * 3장 — 확정이 캘린더로.
 *
 * 확정 카드 → "자동으로" 화살표 → 일정 카드 → 캘린더 탭 안내까지가 한 덩어리다.
 * 그 아래로 **다른 그룹의 일정 두 건**이 이어지며 잘린다 — 캘린더가 쌓여 가는 모습이
 * 마지막 인상이 되게 하려는 것이라, 이 둘을 지우면 "한 번 정하고 끝" 으로 읽힌다.
 */
export function CalendarDemo() {
  return (
    <View
      // 읽을 글이 아니라 **그림**이다. 그대로 두면 스크린리더가 안의 글자를 전부 읽어
      // 버려서, 정작 옆에 있는 진짜 설명 문구에 닿기까지 한참이 걸린다.
      // (같은 처리가 onboarding.tsx 의 「건너뛰기」에도 있다.)
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="flex-1 gap-3 rounded-t-3xl bg-accent-100 px-4 pt-5"
    >
      <View className="flex-row items-center gap-2.5 rounded-2xl bg-surface px-[15px] py-3.5">
        <Ionicons name="checkmark" size={16} color="#118069" />
        <Text className="flex-1 text-[15.5px] font-bold text-ink">연남 서서갈비</Text>
        <View className="rounded-full bg-accent-100 px-2.5 py-[3px]">
          <Text className="text-[11px] font-bold text-accent-800">최종</Text>
        </View>
      </View>

      <View className="items-center gap-[3px] self-center">
        <Ionicons name="arrow-down" size={18} color="#118069" />
        <Text className="text-[11.5px] font-semibold text-accent-800">자동으로</Text>
      </View>

      <EventCard date="8월 15일 (토) 19:00" title="연남 서서갈비" meta="금요일 모임 · 4명" latest />

      <View className="flex-row items-center gap-2.5 rounded-[14px] bg-white/60 px-3.5 py-[11px]">
        <Ionicons name="calendar-outline" size={15} color="#0E6B58" />
        <Text className="text-[12.5px] font-semibold text-accent-800">
          캘린더 탭에서 다시 볼 수 있어요
        </Text>
      </View>

      <EventCard date="8월 22일 (토) 11:30" title="성수 브런치" meta="커플 · 2명" />
      <EventCard date="8월 29일 (토) 18:00" title="동아리 뒤풀이" meta="동아리 뒤풀이 · 8명" />
    </View>
  );
}

function EventCard({
  date,
  title,
  meta,
  latest = false,
}: {
  date: string;
  title: string;
  meta: string;
  /** 방금 확정된 일정. 왼쪽 띠를 진하게 해 이어진 일정들과 구별한다. */
  latest?: boolean;
}) {
  return (
    <View className="flex-row gap-3 rounded-2xl bg-surface px-[15px] py-3.5">
      <View className={`w-[3px] rounded-full ${latest ? 'bg-accent-500' : 'bg-accent-300'}`} />
      <View className="gap-1">
        <Text className="text-[13px] font-bold text-accent-800">{date}</Text>
        <Text className="text-[15px] font-semibold text-ink">{title}</Text>
        <Text className="text-[12.5px] text-ink-muted">{meta}</Text>
      </View>
    </View>
  );
}
