import type { ReactNode } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// ============================================================
// 아래에서 올라오는 시트.
//
// RN 의 Modal 은 "가운데 뜨는 대화상자" 가 아니라 화면 위에 레이어를 얹는 도구라
// 바텀시트도 결국 Modal 로 만든다. 다만 animationType 은 쓰지 않는다 —
// transparent 일 때 'slide' 를 주면 딤 배경까지 같이 쓸려 올라와서
// 화면 위쪽이 늦게 어두워지는 게 눈에 띈다. 딤은 페이드, 시트만 올린다.
// ============================================================

const DURATION_IN = 220;
const DURATION_OUT = 180;

/**
 * 안전영역이 0인 기기(홈 인디케이터·제스처 바 없음)에서도 바닥에 붙지 않게.
 * SafeAreaView 는 "최소 N" 을 표현할 수 없어서 inset 을 직접 읽어 max 를 건다.
 */
const MIN_BOTTOM = 16;

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
}

export function Sheet({ visible, onClose, children }: SheetProps) {
  const insets = useSafeAreaInsets();

  // 닫히는 애니메이션을 보여 주려면 visible 이 false 가 된 뒤에도
  // 잠깐 더 떠 있어야 한다. 그래서 mounted 를 따로 둔다.
  const [mounted, setMounted] = useState(visible);

  // 올라오는 거리는 시트 높이와 같아야 한다. 고정값으로 두면
  // 시트가 그보다 높을 때 첫 프레임에 윗부분이 이미 보이고,
  // 낮을 때는 화면 밖에서 한참 달려와 툭 튀어나오는 것처럼 보인다.
  // 재기 전에는 그릴 수 없으므로 null 로 두고 투명하게 숨긴다.
  const [travel, setTravel] = useState<number | null>(null);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setMounted(true);
      return;
    }

    Animated.timing(progress, {
      toValue: 0,
      duration: DURATION_OUT,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setMounted(false);
    });
  }, [visible, progress]);

  // 높이를 잰 뒤에 올린다.
  useEffect(() => {
    if (!visible || travel === null) return;

    Animated.timing(progress, {
      toValue: 1,
      duration: DURATION_IN,
      useNativeDriver: true,
    }).start();
  }, [visible, travel, progress]);

  if (!mounted) return null;

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [travel ?? 0, 0],
  });

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <View className="flex-1 justify-end">
        {/* 딤. 눌러서 닫는다.
            NativeWind 가 Animated.View 의 className 을 처리한다는 보장이 없어
            바깥은 style 로, 색은 안쪽 Pressable 의 className 으로 준다. */}
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: progress }]}>
          <Pressable className="flex-1 bg-black/30" onPress={onClose} accessibilityLabel="닫기" />
        </Animated.View>

        <Animated.View
          onLayout={(event) => {
            const { height } = event.nativeEvent.layout;
            if (height > 0 && height !== travel) setTravel(height);
          }}
          style={{ transform: [{ translateY }], opacity: travel === null ? 0 : 1 }}
        >
          {/* 시트 안쪽 터치가 딤으로 새지 않게 막는다 */}
          <Pressable
            onPress={() => undefined}
            className="rounded-t-3xl border-t border-surface-border bg-surface"
          >
            <View style={{ paddingBottom: Math.max(insets.bottom, MIN_BOTTOM) }}>
              <View className="items-center pb-1 pt-2.5">
                <View className="h-1 w-9 rounded-full bg-surface-border" />
              </View>

              {children}
            </View>
          </Pressable>
        </Animated.View>
      </View>
    </Modal>
  );
}

export interface ActionSheetItem {
  label: string;
  onPress: () => void;
  /** 되돌릴 수 없는 동작 — 빨간 글자 */
  destructive?: boolean;
  /**
   * 있으면 시트를 닫지 않고 확인 화면으로 바꾼다.
   * 시트에서 시스템 Alert 로 넘어가면 생김새가 튀고 화면이 두 번 바뀐다.
   */
  confirm?: {
    title: string;
    description?: string;
    /** 확인 버튼 라벨. 없으면 label 을 쓴다 */
    confirmLabel?: string;
  };
}

interface ActionSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  items: ActionSheetItem[];
}

/** 제목 + 액션 목록 + 닫기. 항목이 없으면 아예 띄우지 않는다. */
export function ActionSheet({ visible, onClose, title, items }: ActionSheetProps) {
  // 고른 동작은 시트가 완전히 닫힌 뒤에 실행한다.
  // iOS 에서 Modal 이 사라지는 중에 Alert 를 띄우면 삼켜질 수 있기 때문이다.
  const pending = useRef<(() => void) | null>(null);

  // 확인이 필요한 항목을 골랐을 때. 시트는 닫지 않고 내용만 바꾼다.
  const [confirming, setConfirming] = useState<ActionSheetItem | null>(null);

  const handleSelect = useCallback(
    (item: ActionSheetItem) => {
      if (item.confirm) {
        setConfirming(item);
        return;
      }
      pending.current = item.onPress;
      onClose();
    },
    [onClose],
  );

  useEffect(() => {
    if (visible) return;

    // 나가는 애니메이션(180ms)이 끝난 뒤로 미룬다.
    // 확인 화면을 곧바로 비우면 시트가 내려가는 중에 내용이 메뉴로 홱 바뀐다.
    const run = pending.current;
    pending.current = null;

    const timer = setTimeout(() => {
      setConfirming(null);
      run?.();
    }, DURATION_OUT + 40);

    return () => clearTimeout(timer);
  }, [visible]);

  if (confirming?.confirm) {
    const { title: confirmTitle, description, confirmLabel } = confirming.confirm;

    return (
      <Sheet visible={visible} onClose={onClose}>
        <View className="gap-1.5 px-5 pb-1 pt-3">
          <Text className="text-base font-bold text-ink">{confirmTitle}</Text>
          {description ? (
            <Text className="text-sm leading-5 text-ink-muted">{description}</Text>
          ) : null}
        </View>

        <View className="px-5 pt-2">
          <Pressable
            onPress={() => {
              pending.current = confirming.onPress;
              onClose();
            }}
            accessibilityRole="button"
            className="h-14 justify-center border-b border-surface-border active:opacity-60"
          >
            <Text
              className={`text-base font-semibold ${
                confirming.destructive ? 'text-brand-600' : 'text-ink'
              }`}
            >
              {confirmLabel ?? confirming.label}
            </Text>
          </Pressable>

          {/* 시트는 그대로 두고 메뉴로만 되돌아간다 */}
          <Pressable
            onPress={() => setConfirming(null)}
            accessibilityRole="button"
            className="h-14 justify-center active:opacity-60"
          >
            <Text className="text-base text-ink-muted">돌아가기</Text>
          </Pressable>
        </View>
      </Sheet>
    );
  }

  return (
    <Sheet visible={visible} onClose={onClose}>
      {title ? (
        <Text className="px-5 pb-1 pt-2 text-sm text-ink-subtle" numberOfLines={1}>
          {title}
        </Text>
      ) : null}

      <View className="px-5 pt-1">
        {items.map((item, index) => (
          <Pressable
            key={item.label}
            onPress={() => handleSelect(item)}
            accessibilityRole="button"
            className={`h-14 justify-center active:opacity-60 ${
              index === items.length - 1 ? '' : 'border-b border-surface-border'
            }`}
          >
            <Text
              className={`text-base font-semibold ${
                item.destructive ? 'text-brand-600' : 'text-ink'
              }`}
            >
              {item.label}
            </Text>
          </Pressable>
        ))}

        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          className="h-14 justify-center active:opacity-60"
        >
          <Text className="text-base text-ink-muted">닫기</Text>
        </Pressable>
      </View>
    </Sheet>
  );
}
