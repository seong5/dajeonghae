import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * 「동작 줄이기」가 켜져 있는지. 웹의 prefers-reduced-motion 에 해당한다.
 *
 * RN 코어에는 훅이 없고 Reanimated 에만 있는데, 이 앱은 아직 Reanimated 를 쓰지
 * 않기로 했으므로(features/plan/Toast.tsx 주석) AccessibilityInfo 를 직접 감싼다.
 *
 * 첫 프레임은 항상 false 로 시작한다. 비동기로 읽어야 해서 어쩔 수 없고,
 * 쓰는 쪽에서 값이 정해지기 전에는 애니메이션을 시작하지 않도록 ready 를 같이 준다.
 */
export function useReducedMotion(): { reduced: boolean; ready: boolean } {
  const [state, setState] = useState({ reduced: false, ready: false });

  useEffect(() => {
    let alive = true;

    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (alive) setState({ reduced: enabled, ready: true });
    });

    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      setState({ reduced: enabled, ready: true });
    });

    return () => {
      alive = false;
      subscription.remove();
    };
  }, []);

  return state;
}
