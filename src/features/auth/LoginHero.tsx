import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef } from 'react';
import { Animated, Easing, Text, View } from 'react-native';

import { AppLogo, LOGO_RADIUS_RATIO } from '@/components/ui';
import { useReducedMotion } from '@/hooks/useReducedMotion';

// ============================================================
// 로그인 히어로 — 로고와 「모여서 → 투표하고 → 만나요」 한 줄.
//
// 이 한 줄이 태그라인을 대신합니다. 서비스가 뭘 하는지 문장으로 설명하는 대신
// 실제 흐름(모인다 → 투표한다 → 만난다)을 그대로 보여 주고, 마지막 「만나요」에만
// 무게를 실어 도착점을 짚습니다.
//
// 애니메이션은 RN 코어 Animated 로 짭니다. Reanimated 4 가 설치돼 있긴 하지만
// 앱 코드에서 쓴 적이 없고, features/plan/Toast.tsx 가 "이 화면 하나 때문에 모션 규칙을
// 새로 정하지 말자" 며 미뤄 둔 선택입니다. 이미 있는 유일한 애니메이션인
// components/ui/Sheet.tsx 와 같은 방식(timing + useNativeDriver)을 따릅니다.
//
// Sheet.tsx 의 규칙도 그대로 — Animated.View 에는 className 을 믿지 않고 style 을 씁니다.
// ============================================================

const EASE = Easing.bezier(0.2, 0.8, 0.3, 1);

/** 시안(로그인 B3 최종)이 지정한 타임라인. 전체 1.14초 안에 끝납니다. */
const STEPS = {
  logo: { delay: 0, duration: 450 },
  gather: { delay: 280, duration: 400 },
  arrow1: { delay: 400, duration: 300 },
  vote: { delay: 460, duration: 400 },
  arrow2: { delay: 580, duration: 300 },
  meet: { delay: 640, duration: 500 },
} as const;

const LOGO_SIZE = 150;

export function LoginHero() {
  const { reduced, ready } = useReducedMotion();

  // 한 요소당 값 하나(0 → 1). 어떻게 움직일지는 아래에서 interpolate 로 갈라 씁니다.
  const logo = useRef(new Animated.Value(0)).current;
  const gather = useRef(new Animated.Value(0)).current;
  const arrow1 = useRef(new Animated.Value(0)).current;
  const vote = useRef(new Animated.Value(0)).current;
  const arrow2 = useRef(new Animated.Value(0)).current;
  const meet = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // 「동작 줄이기」 값을 읽기 전에는 시작하지 않습니다. 먼저 돌려 버리면
    // 끄고 싶은 사람에게 첫 프레임이 이미 움직인 뒤가 됩니다.
    if (!ready) return;

    const values = [logo, gather, arrow1, vote, arrow2, meet];

    if (reduced) {
      values.forEach((value) => value.setValue(1));
      return;
    }

    const steps: [Animated.Value, { delay: number; duration: number }, boolean][] = [
      [logo, STEPS.logo, true],
      [gather, STEPS.gather, true],
      // 화살표는 fade 만. 같이 움직이면 시선이 세 갈래로 흩어집니다.
      [arrow1, STEPS.arrow1, false],
      [vote, STEPS.vote, true],
      [arrow2, STEPS.arrow2, false],
      [meet, STEPS.meet, true],
    ];

    const animation = Animated.parallel(
      steps.map(([value, step, eased]) =>
        Animated.timing(value, {
          toValue: 1,
          delay: step.delay,
          duration: step.duration,
          easing: eased ? EASE : Easing.linear,
          useNativeDriver: true,
        }),
      ),
    );

    animation.start();
    return () => animation.stop();
  }, [ready, reduced, logo, gather, arrow1, vote, arrow2, meet]);

  return (
    <View className="items-center gap-6">
      <Animated.View
        style={{
          opacity: logo,
          transform: [{ scale: logo.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }) }],
          // 로고 타일(#FFF6E9)과 히어로 배경(brand-50 #FFF4F1)이 거의 같은 색이라,
          // 원본의 옅은 테두리만으로는 타일이 배경에 눌어붙어 보입니다. 그림자로 띄웁니다.
          // Android 의 elevation 은 배경이 있는 View 에만 그려지므로 색과 반지름을 여기 둡니다.
          backgroundColor: '#FFF6E9',
          borderRadius: LOGO_SIZE * LOGO_RADIUS_RATIO,
          shadowColor: '#C8451F',
          shadowOpacity: 0.16,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 10 },
          elevation: 6,
        }}
      >
        <AppLogo size={LOGO_SIZE} />
      </Animated.View>

      {/* 로고에 「다정해」 가 이미 들어 있어 워드마크를 따로 적지 않습니다. */}
      <View className="flex-row items-center gap-2.5">
        <RiseIn value={gather}>
          <Text className="text-[20px] font-semibold text-ink-muted" style={{ letterSpacing: -0.4 }}>
            모여서
          </Text>
        </RiseIn>

        <Arrow value={arrow1} />

        <RiseIn value={vote}>
          <Text className="text-[20px] font-semibold text-ink-muted" style={{ letterSpacing: -0.4 }}>
            투표하고
          </Text>
        </RiseIn>

        <Arrow value={arrow2} />

        <PopIn value={meet}>
          {/* brand-500 은 brand-50 위에서 2.9:1 로 본문 기준(4.5)에 못 미칩니다.
              tailwind.config.js 의 brand-500 주석·HomeHeader.tsx 와 같은 판단으로,
              브랜드 색을 로고와 어긋나게 두지 않기로 한 자리입니다. 앞의 두 단어가
              같은 문장을 이미 읽히는 대비로 들고 있습니다. */}
          <Text className="text-[24px] font-extrabold text-brand-500" style={{ letterSpacing: -0.6 }}>
            만나요
          </Text>
        </PopIn>
      </View>
    </View>
  );
}

/** fade + 아래에서 10px 올라오기 */
function RiseIn({ value, children }: { value: Animated.Value; children: React.ReactNode }) {
  return (
    <Animated.View
      style={{
        opacity: value,
        transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

/**
 * 마지막 단어 전용. 1.06 까지 커졌다 제자리로 가라앉습니다.
 * CSS keyframe 의 0% / 60% / 100% 를 값 하나에 대한 interpolate 로 옮긴 것입니다.
 */
function PopIn({ value, children }: { value: Animated.Value; children: React.ReactNode }) {
  return (
    <Animated.View
      style={{
        opacity: value.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1] }),
        transform: [
          { translateY: value.interpolate({ inputRange: [0, 0.6, 1], outputRange: [10, 0, 0] }) },
          { scale: value.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0.94, 1.06, 1] }) },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}

function Arrow({ value }: { value: Animated.Value }) {
  return (
    <Animated.View style={{ opacity: value }}>
      {/* Ionicons 의 color 는 prop 이라 className 이 안 먹습니다 — ink-subtle 값을 직접 씁니다. */}
      <Ionicons name="arrow-forward" size={15} color="#898F9A" />
    </Animated.View>
  );
}
