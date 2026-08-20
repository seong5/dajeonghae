import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui';
import type { MemberWithProfile } from '@/stores/groupStore';

// ============================================================
// 그룹 홈 머리.
//
// 네비게이션 헤더를 끄고(app/_layout.tsx 의 headerShown: false) 브랜드 색을 상태바까지
// 끌어올린 화면 전용 머리입니다. 그룹에 들어왔다는 걸 색으로 먼저 알리는 자리라
// 시스템 헤더로는 만들 수 없습니다.
//
// 멤버가 여기 있으므로 본문에는 「멤버」 섹션을 따로 두지 않습니다 — 예전에는 확정 약속과
// 진행 중 목록 사이를 가르며 인원수만큼 세로로 늘어났습니다.
// ============================================================

/** 얼굴을 몇 개까지 보여 줄지. 넘치면 숫자만 남는다. */
const FACE_LIMIT = 4;

interface GroupHeaderProps {
  name: string;
  members: MemberWithProfile[] | undefined;
  onBack: () => void;
  onSettings: () => void;
  /** 초대코드는 설정 화면에 있다. 여기서는 그리로 보내기만 한다. */
  onInvite: () => void;
}

export function GroupHeader({ name, members, onBack, onSettings, onInvite }: GroupHeaderProps) {
  const insets = useSafeAreaInsets();
  const shown = members?.slice(0, FACE_LIMIT) ?? [];

  return (
    <View className="bg-brand-500 px-5 pb-6" style={{ paddingTop: insets.top }}>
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
                // 코랄 테두리가 겹친 얼굴을 서로 떼어 놓는다.
                className={`rounded-full border-2 border-brand-500 ${index === 0 ? '' : '-ml-2'}`}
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
