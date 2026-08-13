import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

// ============================================================
// 온보딩을 봤는지.
//
// 기기별로 한 번 보면 되는 것이라 서버(profiles)에 두지 않는다.
// 계정을 옮겨 다녀도 같은 기기에서 다시 보여 줄 이유가 없다.
// ============================================================

const KEY = 'dajeonghae.onboarding.seen';

interface OnboardingState {
  /** null 이면 아직 저장소를 읽기 전 — 이 동안은 화면을 정하면 안 된다. */
  seen: boolean | null;

  load: () => Promise<void>;
  complete: () => Promise<void>;
  /** 개발용 — 다시 보려고 플래그를 지운다 */
  reset: () => Promise<void>;
}

export const useOnboardingStore = create<OnboardingState>((set) => ({
  seen: null,

  load: async () => {
    try {
      const stored = await AsyncStorage.getItem(KEY);
      set({ seen: stored === '1' });
    } catch {
      // 저장소를 못 읽으면 본 것으로 친다. 못 읽는다고 매번 온보딩에
      // 가두는 것보다 그냥 들여보내는 쪽이 낫다.
      set({ seen: true });
    }
  },

  complete: async () => {
    // 화면 전환이 저장보다 늦으면 안 되므로 먼저 바꾸고 뒤에서 저장한다.
    set({ seen: true });
    try {
      await AsyncStorage.setItem(KEY, '1');
    } catch {
      // 저장에 실패하면 다음에 한 번 더 보게 된다. 그 정도는 감수한다.
    }
  },

  reset: async () => {
    await AsyncStorage.removeItem(KEY).catch(() => undefined);
    set({ seen: false });
  },
}));
