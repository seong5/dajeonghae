import { useEffect } from 'react';

import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { usePlanStore } from '@/stores/planStore';

// ============================================================
// 투표 화면 실시간 구독.
//
// 누가 후보를 올리거나 투표하면 보고 있는 사람 화면이 바로 갱신됩니다.
// 변경분을 손으로 합치는 대신 그냥 다시 읽습니다 —
// 후보 수가 많아야 수십 개라 이 편이 단순하고 어긋날 일이 없습니다.
// ============================================================

/** 짧은 시간에 이벤트가 몰려도 재조회는 한 번만 하도록 묶는 간격(ms) */
const REFETCH_DEBOUNCE_MS = 200;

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
      .channel(`plan:${planId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'options', filter: `plan_id=eq.${planId}` },
        scheduleRefetch,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'votes', filter: `plan_id=eq.${planId}` },
        scheduleRefetch,
      )
      .on(
        'postgres_changes',
        // 마감·확정되면 상태가 바뀐다
        { event: 'UPDATE', schema: 'public', table: 'decision_plans', filter: `id=eq.${planId}` },
        scheduleRefetch,
      )
      .subscribe();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [planId, fetchPlanDetail]);
}
