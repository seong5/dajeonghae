import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

interface ScreenProps {
  children: ReactNode;
  /** 내용이 길면 true. 폼처럼 짧은 화면은 false 로 두는 게 자연스럽다. */
  scroll?: boolean;
  /** 헤더가 있는 화면은 'top' 을 빼야 위가 뜨지 않는다. */
  edges?: Edge[];
  className?: string;
  /** 하단 고정 버튼 등 스크롤 영역 밖에 둘 것 */
  footer?: ReactNode;
}

export function Screen({
  children,
  scroll = false,
  edges = ['top', 'left', 'right'],
  className = '',
  footer,
}: ScreenProps) {
  const content = scroll ? (
    <ScrollView
      className="flex-1"
      contentContainerClassName="px-5 pt-4 pb-8 gap-3"
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  ) : (
    <View className={`flex-1 px-5 pt-4 ${className}`}>{children}</View>
  );

  return (
    <SafeAreaView className="flex-1 bg-surface-sunken" edges={edges}>
      {content}
      {footer ? (
        <View className="border-t border-surface-border bg-surface px-5 pb-6 pt-3">{footer}</View>
      ) : null}
    </SafeAreaView>
  );
}
