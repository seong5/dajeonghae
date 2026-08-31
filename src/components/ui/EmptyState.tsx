import type { ReactNode } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

interface EmptyStateProps {
  /** 큼직한 이모지 하나 */
  emoji?: string;
  title: string;
  description?: string;
  /** 설명 아래에 놓을 버튼 하나. 비어 있는 게 사용자 잘못이 아닐 때(불러오기 실패 등) 쓴다. */
  action?: ReactNode;
}

export function EmptyState({ emoji = '🍀', title, description, action }: EmptyStateProps) {
  return (
    <View className="items-center justify-center gap-2 px-6 py-12">
      <Text className="text-4xl">{emoji}</Text>
      <Text className="text-center text-base font-semibold text-ink">{title}</Text>
      {description ? (
        <Text className="text-center text-sm leading-5 text-ink-muted">{description}</Text>
      ) : null}
      {action ? <View className="pt-2">{action}</View> : null}
    </View>
  );
}

export function Loading({ label = '불러오는 중이에요' }: { label?: string }) {
  return (
    <View className="items-center justify-center gap-3 py-12">
      <ActivityIndicator color="#F4603C" />
      <Text className="text-sm text-ink-muted">{label}</Text>
    </View>
  );
}
