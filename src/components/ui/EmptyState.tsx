import { ActivityIndicator, Text, View } from 'react-native';

interface EmptyStateProps {
  /** 큼직한 이모지 하나 */
  emoji?: string;
  title: string;
  description?: string;
}

export function EmptyState({ emoji = '🍀', title, description }: EmptyStateProps) {
  return (
    <View className="items-center justify-center gap-2 px-6 py-12">
      <Text className="text-4xl">{emoji}</Text>
      <Text className="text-center text-base font-semibold text-ink">{title}</Text>
      {description ? (
        <Text className="text-center text-sm leading-5 text-ink-muted">{description}</Text>
      ) : null}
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
