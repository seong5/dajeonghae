import { Text, View } from 'react-native';

import { Avatar } from './Avatar';

/**
 * 겹쳐 놓은 얼굴들.
 *
 * 같은 코드가 세 곳에 생길 참이라 여기로 모았습니다 — 그룹 머리(GroupHeader) ·
 * 확정 카드(ConfirmedCard) · 홈의 그룹 타일(GroupTile). 셋의 차이는 **링 색과 크기뿐**이라
 * 그 둘만 prop 으로 받습니다.
 *
 * **링은 배경색과 같아야** 얼굴을 오려 낸 것처럼 보입니다. 흰 카드 위면 흰색,
 * 코랄 면 위면 코랄입니다. 사진 위처럼 맞출 색이 없는 자리에서는 어두운 링으로 떼어 놓습니다.
 * 첫 얼굴은 겹치는 게 없으니 링도 필요 없습니다.
 */

export interface StackFace {
  user_id: string;
  profile: { nickname: string | null; avatar_url: string | null } | null;
}

/**
 * 크기별 겹침 폭과 `+N` 칸 크기.
 *
 * xs(24) + 링 2px = 28 이 첫 칸이고, 이후는 겹침을 뺀 17px 씩 더해집니다.
 * 넷이면 `28 + 3×17 = 79px` — 홈 그룹 타일의 좁은 쪽 안폭(84px)에 5px 여유로 들어갑니다.
 * 이 숫자를 키우면 **가로 스크롤 타일에서 넷째 칸이 잘립니다.**
 */
const metrics = {
  xs: { overlap: '-ml-[11px]', box: 'h-6 w-6' },
  sm: { overlap: '-ml-2', box: 'h-7 w-7' },
} as const;

export function AvatarStack({
  members,
  limit = 4,
  size = 'sm',
  ring = 'border-surface',
  showOverflow = false,
}: {
  members: StackFace[] | null | undefined;
  /** 세울 **칸** 수. */
  limit?: number;
  size?: 'xs' | 'sm';
  /** 이 스택이 놓이는 면의 색. 얼굴 사이를 갈라 주는 링에 쓴다. */
  ring?: string;
  /**
   * 넘치는 인원을 **마지막 칸의 `+N`** 으로 알릴지.
   *
   * 기본값이 false 인 것은 옆에 「멤버 N명」 같은 글자가 이미 서 있는 자리가 있어서다
   * (GroupHeader). 거기서 `+N` 까지 그리면 같은 말이 두 번이 된다.
   * 반대로 글자를 둘 자리가 없는 홈 그룹 타일은 이걸 켜서 숫자를 `+N` 에 맡긴다.
   *
   * 칸들 **옆에** 숫자를 붙이지 않고 **마지막 칸을** 내주는 이유도 자리다 —
   * 옆에 붙이면 그만큼 폭이 늘어 좁은 타일에서 넷째가 잘린다.
   */
  showOverflow?: boolean;
}) {
  // null 은 "0명" 이 아니라 "못 셌다" 다. 그때는 줄 자체를 그리지 않는다
  // (groupStore 의 memberCount 와 같은 규칙).
  if (!members || members.length === 0) return null;

  const { overlap, box } = metrics[size];

  // 넘치면 마지막 칸을 +N 에 내준다. 그래서 얼굴은 limit - 1 개만 선다.
  const tooMany = showOverflow && members.length > limit;
  const shown = members.slice(0, tooMany ? limit - 1 : limit);
  const hidden = tooMany ? members.length - shown.length : 0;

  return (
    <View className="flex-row">
      {shown.map((member, index) => (
        // 링은 첫 얼굴에도 두른다. 첫 칸만 빼면 그 칸이 4px 작아져 얼굴들이 서로
        // 어긋나 보인다 — 겹치는 게 없어 링이 안 보일 뿐, 자리는 차지해야 한다.
        <View
          key={member.user_id}
          className={`rounded-full border-2 ${ring} ${index === 0 ? '' : overlap}`}
        >
          <Avatar
            size={size}
            nickname={member.profile?.nickname}
            uri={member.profile?.avatar_url}
          />
        </View>
      ))}

      {hidden > 0 ? (
        <View
          className={`${overlap} ${box} items-center justify-center rounded-full border-2 bg-brand-100 ${ring}`}
        >
          <Text className="text-[10px] font-bold text-brand-700">+{hidden}</Text>
        </View>
      ) : null}
    </View>
  );
}
