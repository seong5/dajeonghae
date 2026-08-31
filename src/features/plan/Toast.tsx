import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import { useBottomBarOffset } from '@/components/ui';

export interface ToastAction {
  label: string;
  onPress: () => void;
}

/**
 * 화면 아래에 잠깐 떠 있는 알림.
 *
 * 배지(CopyAddressPill)가 이미 바뀌는데도 이걸 같이 띄우는 이유는, 배지가 화면 맨 위에 있어서
 * 아래쪽을 보고 있으면 바뀐 걸 놓치기 때문입니다.
 *
 * 애니메이션은 넣지 않았습니다. 나타났다 사라지는 시점을 부모가 상태로 쥐고 있어서
 * 지금은 붙였다 떼는 것만으로 충분하고, 여기에 Reanimated 를 끌어오면 이 화면 하나 때문에
 * 모션 규칙을 새로 정해야 합니다.
 *
 * `action` 은 방금 한 일을 무르는 자리입니다 — 되돌릴 수 있는 동작이라면 확인 창으로 한 번 더
 * 묻는 것보다, 하고 나서 무를 길을 열어 두는 편이 손이 덜 갑니다. 대신 부모가 토스트를
 * 더 오래 띄워야 합니다 (1.5초로는 읽고 누를 수 없습니다).
 */
export function Toast({
  message,
  action,
  raised = false,
}: {
  message: string;
  action?: ToastAction;
  raised?: boolean;
}) {
  const bottom = useBottomBarOffset();

  return (
    <View
      accessibilityRole="alert"
      className="absolute left-5 right-5 min-h-12 flex-row items-center gap-2.5 rounded-2xl bg-surface-dark py-2 pl-4 pr-2"
      // 하단 고정 버튼이 떠 있으면 그 위로 올라선다 — 버튼(56)에 간격 10 을 더한 만큼.
      // 겹치면 방금 누른 버튼이 가려져서, 무엇을 눌렀는지 확인할 길이 사라진다.
      style={{ bottom: raised ? bottom + 66 : bottom }}
    >
      <Ionicons name="checkmark" size={17} color="#7FE3CA" />
      <Text className="flex-1 text-[14.5px] font-semibold text-white">{message}</Text>

      {action ? (
        <Pressable
          onPress={action.onPress}
          accessibilityRole="button"
          hitSlop={8}
          className="h-8 justify-center rounded-xl px-3 active:opacity-60"
        >
          {/* 어두운 바탕이라 민트를 밝은 쪽(300)으로 쓴다 — 왼쪽 체크 아이콘과 같은 색이다. */}
          <Text className="text-[14.5px] font-bold text-accent-300">{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
