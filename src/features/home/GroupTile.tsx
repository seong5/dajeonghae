import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import { GroupAvatar } from '@/components/GroupAvatar';
import type { GroupSummary } from '@/stores/groupStore';

/**
 * 그룹 한 칸.
 *
 * 그룹은 목적지가 아니라 이동 수단이라 이름 하나로 충분합니다. 세로 리스트에서 타일로
 * 바꾼 이유는 자리입니다 — 홈이 한 화면에 들어가려면 그룹 셋이 한 줄에 서야 합니다.
 * 대신 좁아진 만큼 보조 글자가 작아지므로, 큰 글꼴에서는 화면이 `GroupRow` 리스트로
 * 되돌립니다 (app/(tabs)/index.tsx).
 */
export function GroupTile({ group, onPress }: { group: GroupSummary; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={group.name}
      className="items-center gap-1.5 rounded-[14px] border border-surface-border bg-surface px-2.5 py-[11px] active:opacity-70"
    >
      <View>
        <GroupAvatar name={group.name} uri={group.image_url} />

        {/* 방장 표시는 GroupRow 와 같은 별이다 — 자리만 아바타 위로 옮겼다. */}
        {group.role === 'owner' ? (
          <View className="absolute -right-1 -top-1">
            <Ionicons name="star" size={12} color="#F4603C" />
          </View>
        ) : null}
      </View>

      <Text className="text-xs font-bold text-ink" numberOfLines={1}>
        {group.name}
      </Text>

      {/* 인원을 못 셌으면 (memberCount === null) 줄 자체를 그리지 않는다. */}
      {group.memberCount === null ? null : (
        <Text className="text-[10.5px] text-ink-subtle">{group.memberCount}명</Text>
      )}
    </Pressable>
  );
}
