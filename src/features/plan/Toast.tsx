import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * 화면 아래에 잠깐 떠 있는 알림.
 *
 * 배지(CopyAddressPill)가 이미 바뀌는데도 이걸 같이 띄우는 이유는, 배지가 화면 맨 위에 있어서
 * 아래쪽을 보고 있으면 바뀐 걸 놓치기 때문입니다.
 *
 * 애니메이션은 넣지 않았습니다. 나타났다 사라지는 시점을 부모가 상태로 쥐고 있어서
 * 지금은 붙였다 떼는 것만으로 충분하고, 여기에 Reanimated 를 끌어오면 이 화면 하나 때문에
 * 모션 규칙을 새로 정해야 합니다.
 */
export function Toast({ message }: { message: string }) {
  const insets = useSafeAreaInsets();

  return (
    <View
      accessibilityRole="alert"
      className="absolute left-5 right-5 h-12 flex-row items-center gap-2.5 rounded-2xl bg-surface-dark px-4"
      style={{ bottom: insets.bottom + 10 }}
    >
      <Ionicons name="checkmark" size={17} color="#7FE3CA" />
      <Text className="flex-1 text-[14.5px] font-semibold text-white">{message}</Text>
    </View>
  );
}
