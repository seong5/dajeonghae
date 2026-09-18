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
 *
 * 모양은 홈에서 바로 아래에 서는 NoUpcoming(features/home/UpcomingCard)에 맞춰 두었습니다 —
 * 점선 · 15px 제목 · py-[22px]. 둘이 세로로 나란히 서는데 테두리 종류와 글자 크기가
 * 다르면 같은 뜻("아직 없어요")이 두 가지 모양으로 읽힙니다.
 */
export function NoPlans({ description }: { description: string }) {
  return (
    // 점선은 이 저장소의 빈 상태 표시다 (NoUpcoming · HiddenCard). 실선은 내용이 있는
    // 카드(PlanRow · UpcomingCard)의 것이라, 실선으로 두면 빈 카드가 내용처럼 보인다.
    <View className="items-center rounded-2xl border border-dashed border-surface-border bg-surface px-4 py-[22px]">
      {/* 간격을 gap 으로 주면 셋이 등간격이 되어 제목과 설명이 한 덩어리로 안 묶인다.
          아이콘 뒤는 넓게(16), 제목과 설명 사이는 좁게(6). */}
      <View className="mb-4 h-11 w-11 items-center justify-center rounded-full bg-brand-100">
        {/* 시안의 글리프 그대로 — 목록에 하나 더한다는 뜻. MDI 폰트는 이미 번들에 들어
            있어서(vector-icons 가 전부 싣는다) Ionicons 밖으로 나가도 비용이 없다.
            색이 brand-600 인 것은 원을 brand-100 으로 올렸기 때문이다 — brand-500 이면
            그 위에서 2.64:1 이라 비텍스트 기준(3:1)에 못 미친다. 600 은 4.07:1. */}
        <MaterialCommunityIcons name="playlist-plus" size={24} color="#CB3F1F" />
      </View>

      <Text className="mb-1.5 text-[15px] font-bold text-ink-muted">지금 정하는 건 없어요</Text>

      {/* ink-subtle 로 더 낮추지 않는다 — 흰 배경에서 3.25:1 이라 본문 기준(4.5)에 못 미친다.
          NoUpcoming 의 설명이 그걸 쓰고 있는데, 맞춰야 할 방향은 그 반대다. */}
      <Text className="text-center text-[13px] leading-5 text-ink-muted">{description}</Text>
    </View>
  );
}
