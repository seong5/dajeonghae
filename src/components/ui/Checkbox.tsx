import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

// ============================================================
// 체크박스.
//
// 로그인 · 이메일 가입 두 화면이 무관용 정책 동의를 받는 데 쓴다
// (App Store 지침 1.2 의 첫 요건). 두 곳에서 쓰므로 인라인으로 두지 않는다.
//
// 라벨을 children 으로 받는 이유: 동의 문구 안에 「이용약관」 같은 링크가
// 중첩 Text 로 들어간다. 줄 전체를 Pressable 로 감싸면 링크를 누를 때도
// 체크가 토글되므로, 네모칸과 문구를 형제로 두고 각각 눌리게 한다.
// ============================================================

interface CheckboxProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  children: ReactNode;
  /** 스크린리더가 읽을 문구. children 이 중첩 Text 라 자동으로는 잘 안 읽힌다. */
  accessibilityLabel: string;
}

export function Checkbox({ checked, onChange, children, accessibilityLabel }: CheckboxProps) {
  return (
    <View className="flex-row items-start gap-2.5">
      <Pressable
        onPress={() => onChange(!checked)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={accessibilityLabel}
        // 네모칸은 22px 인데 터치는 44 여야 한다 (HIG 최소 크기).
        hitSlop={11}
        className="pt-0.5 active:opacity-60"
      >
        <Ionicons
          name={checked ? 'checkbox' : 'square-outline'}
          size={22}
          // className 이 안 먹는 자리다. brand-500 / ink-subtle 과 같은 값.
          color={checked ? '#F4603C' : '#898F9A'}
        />
      </Pressable>

      <View className="flex-1">{children}</View>
    </View>
  );
}
