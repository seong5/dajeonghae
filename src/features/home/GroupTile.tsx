import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import { GroupAvatar } from '@/components/GroupAvatar';
import { AvatarStack } from '@/components/ui';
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

      {/* 「N명」 숫자 대신 얼굴을 세운다 — 누가 있는지가 숫자보다 먼저 읽히고, 넘치는 수는
          마지막 칸의 +N 이 말해 주므로 숫자를 따로 두면 같은 말이 두 번이다.
          얼굴을 못 읽었으면(faces === null) 줄 자체를 그리지 않는다 — memberCount 와 같은 규칙.
          xs 인 것은 자리 때문이다. 좁은 타일 안폭이 84px 뿐이라 sm 으로는 넷이 안 들어간다. */}
      <AvatarStack members={group.faces} limit={4} size="xs" showOverflow />
    </Pressable>
  );
}
