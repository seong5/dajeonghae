import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Text, View } from 'react-native';

/**
 * 「정하는 중」이 비었을 때 서는 카드.
 *
 * 공용 EmptyState(이모지 + 가운데 글)를 안 쓴 이유: 이 자리에서는 빈 상태도 카드 한 장으로
 * 서야 위아래 섹션과 결이 맞습니다. 목록 전체가 비었을 때 쓰는 공용 컴포넌트와는 자리가
 * 다릅니다.
 *
 * 그룹 홈과 홈(내가 할 일)이 함께 씁니다. 서 있는 자리가 달라 권하는 말만 다릅니다.
 */
export function NoPlans({ description }: { description: string }) {
  return (
    <View className="items-center gap-3 rounded-2xl border border-surface-border bg-surface px-4 py-6">
      <View className="h-[52px] w-[52px] items-center justify-center rounded-full bg-brand-50">
        {/* 시안의 글리프 그대로 — 목록에 하나 더한다는 뜻. MDI 폰트는 이미 번들에 들어
            있어서(vector-icons 가 전부 싣는다) Ionicons 밖으로 나가도 비용이 없다. */}
        <MaterialCommunityIcons name="playlist-plus" size={26} color="#F4603C" />
      </View>
      <Text className="text-base font-bold text-ink">지금 정하는 건 없어요</Text>
      <Text className="text-center text-[13.5px] leading-[22px] text-ink-muted">{description}</Text>
    </View>
  );
}
