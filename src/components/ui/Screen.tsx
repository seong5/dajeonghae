import { useEffect, useState, type ReactNode } from 'react';
import { Dimensions, Keyboard, Platform, ScrollView, View } from 'react-native';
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

/**
 * 키보드가 화면 바닥에서 가리는 높이. 안 떠 있으면 0입니다.
 *
 * **`KeyboardAvoidingView` 를 쓰지 않는 이유**가 있습니다. RN 의 그것은 자기 `onLayout`
 * 프레임(= **부모 기준** 좌표)과 키보드의 `screenY`(= **화면 기준** 좌표)를 빼서 가릴
 * 높이를 구합니다. 두 화면이 같은 좌표계일 때만 맞는 식이라, `presentation: 'modal'`
 * 처럼 위가 밀려 있는 화면에서는 **밀린 만큼 덜 잡아** 버튼이 키보드 밑에 그대로
 * 남습니다 (그룹 만들기 · 참여 · 일정 추가가 전부 모달입니다).
 *
 * 그래서 양쪽 다 화면 기준으로만 계산합니다 — 창 높이에서 키보드 윗변을 뺍니다.
 * 모달이든 아니든 이 골격의 바닥은 화면 바닥이므로 이 값이 곧 필요한 여백입니다.
 *
 * iOS 전용입니다. 안드로이드는 `windowSoftInputMode=adjustResize`(Expo 기본)가 창
 * 자체를 줄여 주므로 여기서 또 밀면 두 번 밀립니다.
 */
function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;

    // will* 를 쓴다 — did* 는 키보드가 다 올라온 **뒤**에 와서 버튼이 한 박자 늦게 뛴다.
    const onFrame = Keyboard.addListener('keyboardWillChangeFrame', (event) => {
      setInset(Math.max(Dimensions.get('window').height - event.endCoordinates.screenY, 0));
    });
    const onHide = Keyboard.addListener('keyboardWillHide', () => setInset(0));

    return () => {
      onFrame.remove();
      onHide.remove();
    };
  }, []);

  return inset;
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
  const keyboardInset = useKeyboardInset();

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
      {/*
        키보드가 footer 를 덮지 않게 바닥을 그만큼 들어 올린다.

        이 골격을 쓰는 화면은 거의 다 **폼 + 하단 고정 버튼**입니다(그룹 만들기 · 참여 ·
        일정 추가 · 정하기 만들기 · 고치기 · 후보 올리기). 여기 없으면 입력칸을 누르는
        순간 제출 버튼이 키보드 밑으로 사라집니다 — 화면마다 따로 감싸는 대신 골격이
        한 번 맡습니다.
      */}
      <View style={{ flex: 1, paddingBottom: keyboardInset }}>
        {content}
        {footer ? (
          <View
            className="border-t border-surface-border bg-surface px-5 pt-3"
            // 키보드가 떠 있으면 홈 인디케이터는 그 밑에 깔려 피할 것이 없다.
            // 그대로 두면 버튼이 키보드 위에 붕 뜬다.
            style={{ paddingBottom: keyboardInset > 0 ? 12 : bottom }}
          >
            {footer}
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}
