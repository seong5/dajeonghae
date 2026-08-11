import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

interface CardProps {
  children: ReactNode;
  onPress?: () => void;
  className?: string;
  /** 확정된 항목처럼 강조하고 싶을 때 */
  highlighted?: boolean;
}

export function Card({ children, onPress, className = '', highlighted = false }: CardProps) {
  const base = `rounded-2xl border p-4 ${
    highlighted ? 'border-accent-300 bg-accent-100/40' : 'border-surface-border bg-surface'
  } ${className}`;

  if (!onPress) {
    return <View className={base}>{children}</View>;
  }

  return (
    <Pressable onPress={onPress} accessibilityRole="button" className={`${base} active:opacity-70`}>
      {children}
    </Pressable>
  );
}
