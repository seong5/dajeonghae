import { useEffect } from 'react';

import { env } from '@/lib/env';
import { reportError } from '@/lib/report';
import { supabase } from '@/lib/supabase';
import { usePlanStore } from '@/stores/planStore';

// ============================================================
// 투표 화면 실시간 구독.
//
// 누가 후보를 올리거나 투표하면 보고 있는 사람 화면이 바로 갱신됩니다.
// 변경분을 손으로 합치는 대신 그냥 다시 읽습니다 —
// 후보 수가 많아야 수십 개라 이 편이 단순하고 어긋날 일이 없습니다.
//
// **구독 대상은 decision_plans 하나뿐입니다.** 전에는 options·votes 도 직접
// 구독했지만, DELETE 이벤트에는 RLS 가 적용되지 않아(행이 이미 지워져 권한을
// 확인할 방법이 없음) 남의 그룹 후보·투표가 그대로 새어 나갔습니다. 아래 filter
// 는 클라이언트가 정하는 것이라 서버가 강제해 주지도 않습니다.
//
// 그래서 두 테이블을 publication 에서 빼고, 후보·투표가 바뀌면 트리거가 부모
// plan 의 updated_at 만 건드리게 했습니다(20260818081933_realtime_scope.sql).
// 이 훅은 payload 를 한 번도 보지 않고 어떤 이벤트든 다시 읽기만 하므로,
// "뭔가 바뀌었다" 는 신호 하나로 충분합니다.
// ============================================================

/** 짧은 시간에 이벤트가 몰려도 재조회는 한 번만 하도록 묶는 간격(ms) */
const REFETCH_DEBOUNCE_MS = 200;

/**
 * 채널 이름에 붙일 일련번호.
 *
 * supabase-js 는 같은 이름의 채널이 아직 살아 있으면 새로 만들지 않고 그 채널을 돌려줍니다.
 * 이름이 겹치면 두 가지로 망가집니다:
 *   - 같은 정하기 화면이 동시에 두 장이면(같은 라우트가 두 번 push) 뒤에 온 쪽이 이미
 *     subscribe 된 채널에 콜백을 걸다 에러를 던집니다.
 *   - 정리(removeChannel)는 서버 왕복이 끝나야 완료되므로, cleanup 직후 다시 구독하면
 *     (Fast Refresh 등) 나가는 중인 채널을 받아 와 에러도 없이 구독만 조용히 사라집니다.
 * 게다가 채널을 나눠 쓰면 한쪽이 화면을 닫을 때 다른 쪽 구독까지 끊깁니다.
 * 이름을 매번 다르게 해서 아예 겹치지 않게 합니다. 자세한 내용은 TROUBLESHOOTING.md 사례 1.
 */
let channelSeq = 0;

export function useRealtimePlan(planId: string | undefined) {
  const fetchPlanDetail = usePlanStore((state) => state.fetchPlanDetail);

  useEffect(() => {
    if (!planId || !env.isConfigured) return;

    void fetchPlanDetail(planId);

    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const scheduleRefetch = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        if (!cancelled) void fetchPlanDetail(planId);
      }, REFETCH_DEBOUNCE_MS);
    };

    const channel = supabase
      .channel(`plan:${planId}:${(channelSeq += 1)}`)
      .on(
        'postgres_changes',
        // 후보 등록·투표·취소는 트리거가 이 행의 updated_at 을 건드려 알려 준다.
        // 마감·확정으로 status 가 바뀌는 것도 같은 UPDATE 로 들어온다.
        { event: 'UPDATE', schema: 'public', table: 'decision_plans', filter: `id=eq.${planId}` },
        scheduleRefetch,
      )
      // 상태 콜백을 넘기지 않으면 구독 실패가 통째로 삼켜집니다.
      // "어? 상대가 투표했는데 왜 안 바뀌지" 로만 나타나고 로그에 아무것도
      // 남지 않는 것이 가장 잡기 어려운 실패였습니다 (TROUBLESHOOTING.md 사례 1).
      .subscribe((status, error) => {
        if (status === 'SUBSCRIBED' || status === 'CLOSED') return;
        reportError('실시간 구독이 열리지 않았어요', { code: status, message: error?.message });
      });

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [planId, fetchPlanDetail]);
}
