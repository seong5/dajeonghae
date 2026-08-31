import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'md' | 'lg';

interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  size?: Size;
  disabled?: boolean;
  loading?: boolean;
  /** 라벨 왼쪽에 놓을 아이콘 */
  icon?: ReactNode;
  className?: string;
}

const containerByVariant: Record<Variant, string> = {
  primary: 'bg-brand-500 active:bg-brand-600',
  // 옅은 살구 면(brand-50)만으로는 배경(surface-sunken)에서 버튼으로 안 읽힌다.
  // 채움과 같은 코랄로 윤곽을 그어 primary 와 "채운 것 / 선만 그린 것" 한 쌍이 되게 한다.
  secondary: 'bg-brand-50 border border-brand-500 active:bg-brand-100',
  ghost: 'bg-transparent border border-surface-border active:bg-surface-sunken',
  danger: 'bg-transparent border border-brand-200 active:bg-brand-50',
};

const labelByVariant: Record<Variant, string> = {
  primary: 'text-white',
  secondary: 'text-brand-700',
  ghost: 'text-ink-muted',
  danger: 'text-brand-600',
};

const sizeClasses: Record<Size, string> = {
  md: 'h-11 px-4 rounded-xl',
  lg: 'h-14 px-5 rounded-2xl',
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  icon,
  className = '',
}: ButtonProps) {
  const inactive = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      // loading 이면 라벨 Text 가 스피너로 교체돼 버튼의 이름이 사라진다. 이름은 유지한다.
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      className={`flex-row items-center justify-center gap-2 ${sizeClasses[size]} ${
        containerByVariant[variant]
      } ${inactive ? 'opacity-40' : ''} ${className}`}
    >
      {loading ? (
        <ActivityIndicator size="small" color={variant === 'primary' ? '#FFFFFF' : '#F4603C'} />
      ) : (
        <>
          {icon ? <View>{icon}</View> : null}
          <Text
            className={`text-base font-semibold ${labelByVariant[variant]}`}
            numberOfLines={1}
          >
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}
