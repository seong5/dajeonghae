import { LinearGradient } from 'expo-linear-gradient';
import { useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, useBottomBarOffset } from '@/components/ui';
import { CalendarDemo, ChatDemo, VoteDemo } from '@/features/onboarding';
import { useOnboardingStore } from '@/stores/onboardingStore';

// ============================================================
// 온보딩 3장 — 디자인 「온보딩 A안」.
//
// 문제 → 해결 → 결과 순서로, 서비스가 없애려는 상황을 먼저 보여 준다.
//
// 골격이 이 화면의 전부다. 셋을 지키지 않으면 A안이 아니게 된다.
//
//   ① 텍스트 블록의 높이가 세 장 모두 같다(MIN_TEXT_HEIGHT). 장을 넘겨도 제목이 같은
//      자리에 있어야 한다. 예전에는 데모를 세로 가운데 두어 장마다 제목이 튀었다.
//   ② 데모 시트가 버튼 뒤까지 흐른다. 마지막 카드가 잘려야 "더 있다" 가 읽힌다.
//      그래서 버튼은 흐름 밖(absolute)에 있고, 그 아래 페이드가 잘린 경계를 정리한다.
//   ③ 데모 면의 색이 서사를 나른다 — brand-50(문제) → surface-sunken(행동) →
//      accent-100(결과). 눈표 색도 코랄 → 회색 → 민트로 함께 움직인다.
//
// 데모 그림 셋은 src/features/onboarding/ 에 있다. 재사용 컴포넌트가 아닌 이유는
// 그 폴더의 index.ts 에 적어 두었다.
// ============================================================

/**
 * 텍스트 블록의 최소 높이. 고정이 아니라 최소인 것은 기기 글꼴을 키운 사람 때문이다 —
 * 고정하면 세 줄짜리 설명이 잘린다. 늘어나면 그만큼 데모가 줄어든다.
 */
const MIN_TEXT_HEIGHT = 200;

const PAGES = [
  {
    key: 'problem',
    eyebrow: '1 / 3 · 이런 적 있죠',
    eyebrowClass: 'text-brand-600',
    title: '“아무거나…\n다 좋아…”',
    description: '그러다 아무것도 안 정해지고 약속은 흐지부지되죠.',
  },
  {
    key: 'solution',
    eyebrow: '2 / 3 · 이렇게 정해요',
    eyebrowClass: 'text-ink-muted',
    title: '후보 올리고,\n좋아요 싫어요만',
    description: '누구나 후보를 올리고 한 번씩 누르면 돼요. 마감 시각이 되면 자동으로 정해져요.',
  },
  {
    key: 'result',
    eyebrow: '3 / 3 · 그리고 끝',
    eyebrowClass: 'text-accent-700',
    title: '정해지면\n캘린더까지',
    description: '확정된 약속은 그룹 캘린더에 바로 올라가요.',
  },
] as const;

export default function OnboardingScreen() {
  const { width } = useWindowDimensions();
  const complete = useOnboardingStore((state) => state.complete);
  // 바닥에 서는 것들의 하나뿐인 기준. 여기서 직접 숫자를 적으면 다른 화면의 같은 모양
  // 버튼과 높이가 어긋난다 (Screen.tsx 의 주석 참고).
  const bottomBar = useBottomBarOffset();

  const listRef = useRef<FlatList>(null);
  const [index, setIndex] = useState(0);

  const isLast = index === PAGES.length - 1;

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / width);
    if (next !== index) setIndex(next);
  };

  const handleNext = () => {
    if (isLast) {
      void complete();
      return;
    }
    listRef.current?.scrollToOffset({ offset: (index + 1) * width, animated: true });
  };

  // 바닥 안전영역은 SafeAreaView 가 아니라 아래의 페이드+버튼이 맡는다. 여기서 맡기면
  // 데모 시트가 홈 인디케이터 위에서 끝나 「버튼 뒤로 흘러 잘린다」가 성립하지 않는다.
  return (
    <SafeAreaView className="flex-1 bg-surface-sunken" edges={['top', 'left', 'right']}>
      {/* 진행 바와 건너뛰기는 장을 넘겨도 제자리다. FlatList 밖에 둔다. */}
      <View className="flex-row items-center gap-2 px-5 pt-2">
        {PAGES.map((page, barIndex) => (
          <View
            key={page.key}
            className={`h-[3px] flex-1 rounded-full ${
              barIndex <= index ? 'bg-brand-500' : 'bg-brand-100'
            }`}
          />
        ))}

        {/* 마지막 장에는 건너뛰기가 없다. 자리는 남겨 둬야 진행 바가 안 흔들린다. */}
        <Pressable
          onPress={() => void complete()}
          disabled={isLast}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="온보딩 건너뛰기"
          accessibilityElementsHidden={isLast}
          importantForAccessibility={isLast ? 'no-hide-descendants' : 'auto'}
          className={`ml-1.5 ${isLast ? 'opacity-0' : ''}`}
        >
          <Text className="text-[12.5px] font-semibold text-ink-muted">건너뛰기</Text>
        </Pressable>
      </View>

      <FlatList
        ref={listRef}
        data={PAGES}
        keyExtractor={(page) => page.key}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        renderItem={({ item, index: pageIndex }) => (
          <View style={{ width }} className="flex-1">
            <View
              style={{ minHeight: MIN_TEXT_HEIGHT }}
              className="gap-[11px] px-[22px] pb-0 pt-[30px]"
            >
              <Text className={`text-[13.5px] font-bold ${item.eyebrowClass}`}>{item.eyebrow}</Text>
              <Text className="text-hero text-ink" accessibilityRole="header">
                {item.title}
              </Text>
              <Text className="text-[14.5px] leading-6 text-ink-muted">{item.description}</Text>
            </View>

            {/* 데모는 좌우 20 여백만 두고 아래로 흐른다. 버튼 뒤에서 잘린다. */}
            <View className="flex-1 px-5">
              {pageIndex === 0 ? <ChatDemo /> : null}
              {pageIndex === 1 ? <VoteDemo /> : null}
              {pageIndex === 2 ? <CalendarDemo /> : null}
            </View>
          </View>
        )}
      />

      {/* 데모 위에 얹힌다. 페이드가 없으면 카드가 하드 엣지로 뚝 끊겨 보인다.
          그라디언트는 **깔개로만** 쓰고 여백은 그 위의 View 가 맡는다 —
          LinearGradient 에 className 을 주면 조용히 무시된다. NativeWind 가
          서드파티 컴포넌트 중 react-native-safe-area-context 만 등록해 두고
          (react-native-css-interop/dist/runtime/third-party-libs/) expo-linear-gradient
          는 없기 때문이다. 에러도 경고도 없이 버튼이 화면 끝까지 붙는다. */}
      <View className="absolute inset-x-0 bottom-0" pointerEvents="box-none">
        <LinearGradient
          colors={['rgba(255,249,246,0)', '#FFF9F6']}
          locations={[0, 0.38]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        <View className="px-5 pt-4" style={{ paddingBottom: bottomBar }}>
          <Button label={isLast ? '시작하기' : '다음'} size="lg" onPress={handleNext} />
        </View>
      </View>
    </SafeAreaView>
  );
}
