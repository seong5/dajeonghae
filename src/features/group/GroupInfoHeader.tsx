import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// ============================================================
// 그룹 정보 화면의 머리.
//
// 그룹 홈(GroupHeader)·정하기 상세(PlanHeader)와 같은 골격입니다 — 네비 헤더를 끄고
// 상태바까지 색을 끌어올립니다.
//
// 다만 색은 중립입니다. 이 앱에서 코랄은 "고르는 중", 민트는 "정해졌어요" 를 뜻하는데
// 그룹 정보는 상태가 없는 화면입니다. 여기에 코랄을 쓰면 홈(brand-500) 바로 뒤에 코랄
// 머리가 하나 더 나오고, 화면 안의 코랄이 넷(머리·복사·공유·삭제)으로 흩어져 정작 눌러야
// 할 것이 안 도드라집니다. 머리를 먹색으로 낮추면 코랄이 아래 셋에만 남습니다.
//
//   [‹]                        편집
//   커플  ★
//   매주 토요일 만나는 사람들
//   지민님이 만든 그룹 · 멤버 2명
//
// 별은 **지금 방장**을, 부제는 **만든 사람**을 말합니다. 방장을 넘기면 둘이 갈리므로
// 같은 값으로 묶지 않았습니다.
// ============================================================

interface GroupInfoHeaderProps {
  name: string;
  description: string | null;
  memberCount: number;
  /** groups.created_by 가 나인지. role 이 아니다 — 방장은 넘겨받을 수 있다. */
  createdByMe: boolean;
  /** 만든 사람이 아직 멤버로 남아 있으면 그 이름. 나갔거나 탈퇴했으면 null. */
  creatorNickname: string | null;
  isOwner: boolean;
  editing: boolean;
  saving: boolean;
  onBack: () => void;
  onToggleEdit: () => void;
}

export function GroupInfoHeader({
  name,
  description,
  memberCount,
  createdByMe,
  creatorNickname,
  isOwner,
  editing,
  saving,
  onBack,
  onToggleEdit,
}: GroupInfoHeaderProps) {
  const insets = useSafeAreaInsets();

  return (
    <View className="bg-surface-dark px-5 pb-6" style={{ paddingTop: insets.top }}>
      <StatusBar style="light" />

      <View className="h-10 flex-row items-center">
        <Pressable onPress={onBack} hitSlop={12} accessibilityLabel="뒤로">
          <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
        </Pressable>

        <View className="flex-1" />

        {/* 이름·설명은 한 번 정하면 잘 안 고친다. 늘 펼쳐 두는 대신 여기로 접었다. */}
        {isOwner ? (
          <Pressable
            onPress={onToggleEdit}
            disabled={saving}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityState={{ disabled: saving, busy: saving }}
          >
            <Text className="text-[15px] font-semibold text-white">
              {saving ? '저장 중…' : editing ? '완료' : '편집'}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <View className="gap-2 pt-1">
        <View className="flex-row items-center gap-2">
          <Text
            className="flex-1 text-[28px] font-extrabold leading-[34px] tracking-tight text-white"
            numberOfLines={2}
          >
            {name}
          </Text>
          {isOwner ? <Ionicons name="star" size={16} color="#FFC7B8" /> : null}
        </View>

        {description ? <Text className="text-sm text-white/75">{description}</Text> : null}

        <Text className="text-sm text-white/75">
          {describeOrigin(createdByMe, creatorNickname)}멤버 {memberCount}명
        </Text>
      </View>
    </View>
  );
}

/** "내가 만든 그룹 · " / "지민님이 만든 그룹 · " / "" — 뒤에 멤버 수가 붙는다. */
function describeOrigin(createdByMe: boolean, creatorNickname: string | null): string {
  if (createdByMe) return '내가 만든 그룹 · ';
  // 만든 사람이 나갔거나 탈퇴하면 이름을 알 길이 없다. 그때는 아예 말하지 않는다.
  if (creatorNickname) return `${creatorNickname}님이 만든 그룹 · `;
  return '';
}
