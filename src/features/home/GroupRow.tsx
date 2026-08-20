import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import type { GroupSummary } from '@/stores/groupStore';

/**
 * 내 그룹 한 줄.
 *
 * 그룹은 목적지가 아니라 이동 수단이라 한 줄로 압축했습니다. 설명·초대코드는 그룹 정보
 * 화면에 있고, 여기서 자리를 차지할 이유가 없습니다.
 */
export function GroupRow({ group, onPress }: { group: GroupSummary; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="flex-row items-center gap-3 rounded-[14px] border border-surface-border bg-surface px-4 py-3.5 active:opacity-70"
    >
      <View className="h-9 w-9 items-center justify-center rounded-xl bg-brand-100">
        <Text className="text-[15px] font-extrabold text-brand-700">
          {group.name.trim().charAt(0) || '🍀'}
        </Text>
      </View>

      <Text className="flex-1 text-[15px] font-semibold text-ink" numberOfLines={1}>
        {group.name}
      </Text>

      {group.role === 'owner' ? <Ionicons name="star" size={12} color="#F4603C" /> : null}
      <Ionicons name="chevron-forward" size={17} color="#898F9A" />
    </Pressable>
  );
}
