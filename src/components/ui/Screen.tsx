import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';

/**
 * 바닥에 고정되는 것이 바닥에서 얼마나 떨어져야 하는지 — **하나뿐인 기준**입니다.
 *
 * 붙어 있는 바(`Screen` 의 footer · 그룹 홈의 「정하기 만들기」)든 떠 있는 것(정하기
 * 상세의 고정 버튼 · `Toast`)이든 **전부 이 값**을 씁니다. 예전에는 화면마다
 * `max(inset,20)`(34) · `SafeAreaView + pb-6`(58) · 이 식(46)이 섞여 있어서, 이어지는
 * 두 화면의 같은 모양 버튼이 서로 다른 높이에 섰습니다.
 *
 * 홈 인디케이터가 있는 기기에서는 그 띠(34)를 넘겨야 합니다 — 안 그러면 버튼이 띠와
 * 겹치고 쓸어 올리는 제스처와도 가까워집니다. 인디케이터가 없는 기기에서는 12 를
 * 바닥으로 깔아 예전에 쓰던 24 가 그대로 나오게 두었습니다.
 *
 * 한 화면에 여러 개가 바닥에 서면(버튼 + 토스트) 이 값을 **기준으로 쌓으세요**.
 * 각자 숫자를 적으면 언젠가 서로를 덮습니다.
 */
export function useBottomBarOffset(): number {
  const insets = useSafeAreaInsets();

  return Math.max(insets.bottom, 12) + 12;
}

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
  const bottom = useBottomBarOffset();

  // footer 가 있으면 안전영역은 footer 가 맡는다. SafeAreaView 에 맡기면 바가 인디케이터
  // 위에서 끝나고 그 아래로 페이지 배경이 비쳐, 바닥까지 내려오는 다른 바들과 어긋난다.
  const safeEdges = footer ? edges.filter((edge) => edge !== 'bottom') : edges;
  const content = scroll ? (
    <ScrollView
      className="flex-1"
      // className 은 여기서도 받는다. 예전에는 이 가지가 그냥 무시해서, scroll 과 함께
      // 넘긴 여백이 아무 말 없이 사라졌다 (app/blocked.tsx 가 실제로 당하고 있었다).
      contentContainerClassName={`px-5 pt-4 pb-8 gap-3 ${className}`}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  ) : (
    <View className={`flex-1 px-5 pt-4 ${className}`}>{children}</View>
  );

  return (
    <SafeAreaView className="flex-1 bg-surface-sunken" edges={safeEdges}>
      {content}
      {footer ? (
        <View
          className="border-t border-surface-border bg-surface px-5 pt-3"
          style={{ paddingBottom: bottom }}
        >
          {footer}
        </View>
      ) : null}
    </SafeAreaView>
  );
}
