import { useEffect } from 'react';

import { env } from '@/lib/env';
import { useModerationStore } from '@/stores/moderationStore';

// ============================================================
// 신고 · 차단 목록 읽어 오기.
//
// usePushRegistration 과 같은 시그니처다 — 로그인 상태를 받아 한 번만 읽는다.
// 화면마다 부르지 않는 이유: 가려야 할 것이 후보 · 정하기 · 일정 · 이름으로
// 흩어져 있어서, 화면 단위로 읽으면 같은 질의가 탭을 옮길 때마다 반복된다.
//
// 실패해도 조용히 넘어간다. 못 읽으면 아무것도 가려지지 않을 뿐이고,
// 그것 때문에 앱을 못 쓰게 만들 이유는 없다 (스토어가 경고만 남긴다).
// ============================================================
export function useModeration(enabled: boolean) {
  const fetchModeration = useModerationStore((state) => state.fetchModeration);
  const reset = useModerationStore((state) => state.reset);

  useEffect(() => {
    if (!enabled || !env.isConfigured) {
      // 로그아웃하면 비운다 — 다음 사람 화면에 앞사람의 차단이 남으면 안 된다.
      reset();
      return;
    }

    void fetchModeration();
  }, [enabled, fetchModeration, reset]);
}
