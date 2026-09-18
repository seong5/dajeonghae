import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui';
import type { MemberWithProfile } from '@/stores/groupStore';

// ============================================================
// 그룹 홈 머리.
//
// 네비게이션 헤더를 끄고(app/_layout.tsx 의 headerShown: false) 색을 상태바까지
// 끌어올린 화면 전용 머리입니다. 그룹에 들어왔다는 걸 먼저 알리는 자리라
// 시스템 헤더로는 만들 수 없습니다.
//
// 대표 이미지가 있으면 그 사진이 코랄 면을 대신합니다 — 그룹을 알리는 일을 브랜드 색
// 대신 그 그룹의 사진이 맡습니다. 사진이 임의의 밝기라 흰 글자가 죽지 않게 어두운
// 스크림을 한 겹 깝니다 (순백 사진 기준 이름 3.95:1 — 큰 글자 기준 3:1 을 넘깁니다).
// 사진이 없으면 지금까지와 똑같은 코랄 면입니다.
//
// 멤버가 여기 있으므로 본문에는 「멤버」 섹션을 따로 두지 않습니다 — 예전에는 확정 약속과
// 진행 중 목록 사이를 가르며 인원수만큼 세로로 늘어났습니다.
// ============================================================

/** 얼굴을 몇 개까지 보여 줄지. 넘치면 숫자만 남는다. */
const FACE_LIMIT = 4;

interface GroupHeaderProps {
  name: string;
  /** 대표 이미지. 없으면 이름 첫 글자로 그린다. */
  imageUrl?: string | null;
  members: MemberWithProfile[] | undefined;
  onBack: () => void;
  onSettings: () => void;
  /** 초대코드는 설정 화면에 있다. 여기서는 그리로 보내기만 한다. */
  onInvite: () => void;
}

export function GroupHeader({
  name,
  imageUrl,
  members,
  onBack,
  onSettings,
  onInvite,
}: GroupHeaderProps) {
  const insets = useSafeAreaInsets();
  const shown = members?.slice(0, FACE_LIMIT) ?? [];

  return (
    <View className="bg-brand-500 px-5 pb-6" style={{ paddingTop: insets.top }}>
      {/* 코랄 바닥은 남겨 둔다 — 사진이 없을 때의 모습이자, 사진이 받아지는 동안
          깔려 있을 면이다. 흰 화면이 번쩍이지 않는다.
          RN 은 나중에 오는 형제가 위에 그려지므로 zIndex 가 필요 없다. */}
      {imageUrl ? (
        <>
          <Image source={{ uri: imageUrl }} resizeMode="cover" className="absolute inset-0" />
          <View className="absolute inset-0 bg-black/50" />
        </>
      ) : null}

      <View className="h-10 flex-row items-center">
        <Pressable onPress={onBack} hitSlop={12} accessibilityLabel="뒤로">
          <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
        </Pressable>
        <View className="flex-1" />
        <Pressable onPress={onSettings} hitSlop={12} accessibilityLabel="그룹 설정">
          <Ionicons name="settings-outline" size={21} color="#FFFFFF" />
        </Pressable>
      </View>

      <View className="gap-3 pt-1">
        <Text className="text-[28px] font-extrabold leading-[34px] text-white" numberOfLines={2}>
          {name}
        </Text>

        <View className="flex-row items-center gap-2.5">
          <View className="flex-row">
            {shown.map((member, index) => (
              <View
                key={member.user_id}
                // 테두리는 배경색과 같아야 얼굴을 오려낸 것처럼 보인다. 코랄 면 위에서는
                // 코랄이지만, 사진 위에서는 맞출 색이 없으므로 스크림과 같은 결의
                // 어두운 링으로 떼어 놓는다.
                className={`rounded-full border-2 ${
                  imageUrl ? 'border-black/30' : 'border-brand-500'
                } ${index === 0 ? '' : '-ml-2'}`}
              >
                <Avatar
                  size="sm"
                  nickname={member.profile?.nickname}
                  uri={member.profile?.avatar_url}
                />
              </View>
            ))}
          </View>

          {members ? <Text className="text-sm text-brand-100">멤버 {members.length}명</Text> : null}

          <View className="flex-1" />

          <Pressable
            onPress={onInvite}
            accessibilityRole="button"
            // 32 + 6×2 = 44 (HIG 최소). 머리 안의 알약이라 높이를 키울 수 없어 hitSlop 으로.
            hitSlop={6}
            // 흰색 22% 오버레이. 코랄 위에서 흰 버튼보다 조용하고, 그림자 없이도 떠 보인다.
            className="h-8 flex-row items-center gap-1.5 rounded-full bg-white/20 px-3 active:bg-white/30"
          >
            <Ionicons name="add" size={14} color="#FFFFFF" />
            <Text className="text-[13px] font-semibold text-white">초대</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
