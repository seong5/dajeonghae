import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

// ============================================================
// 차단한 사람이 올린 후보 자리표시자.
//
// 카드를 **없애지 않는** 이유: 없애면 "후보 3개" 라고 적혀 있는데 두 개만
// 보이고, 그 후보가 확정되면 결과를 설명할 방법이 없다. 표는 그대로 세어지므로
// (차단은 표시에만 영향을 준다) 자리는 남겨 두고 내용만 접는다.
//
// 신고한 것은 이 컴포넌트를 쓰지 않는다 — 신고는 차단보다 강한 조치라
// 호출부가 아예 그리지 않는다.
// ============================================================

interface HiddenCardProps {
  /** 「차단한 분이 올린 후보예요」 처럼, 무엇이 가려졌는지 */
  label: string;
  children: ReactNode;
}

export function HiddenCard({ label, children }: HiddenCardProps) {
  const [revealed, setRevealed] = useState(false);

  if (revealed) return <>{children}</>;

  return (
    <Pressable
      onPress={() => setRevealed(true)}
      accessibilityRole="button"
      accessibilityLabel={`${label}. 눌러서 보기`}
      className="flex-row items-center gap-2 rounded-2xl border border-dashed border-surface-border bg-surface-sunken px-4 py-3.5 active:opacity-60"
    >
      <Ionicons name="eye-off-outline" size={16} color="#898F9A" />
      <Text className="flex-1 text-sm text-ink-muted">{label}</Text>
      <Text className="text-sm font-semibold text-brand-600">보기</Text>
    </Pressable>
  );
}
