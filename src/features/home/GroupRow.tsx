import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import { GroupAvatar } from '@/components/GroupAvatar';
import { AvatarStack } from '@/components/ui';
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
      <GroupAvatar name={group.name} uri={group.image_url} />

      <Text className="flex-1 text-[15px] font-semibold text-ink" numberOfLines={1}>
        {group.name}
      </Text>

      {/* 타일과 같은 정보를 준다. 이쪽은 폭이 넉넉해 sm 을 쓴다 —
          이 줄은 큰 글꼴에서 타일 대신 서는 자리라 얼굴도 같이 커지는 편이 맞다. */}
      <AvatarStack members={group.faces} limit={4} size="sm" showOverflow />

      {group.role === 'owner' ? <Ionicons name="star" size={12} color="#F4603C" /> : null}
      <Ionicons name="chevron-forward" size={17} color="#898F9A" />
    </Pressable>
  );
}
