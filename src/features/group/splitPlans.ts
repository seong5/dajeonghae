import type { PlanSummary } from '@/stores/planStore';

/**
 * 정하기를 세 갈래로.
 *
 * tie 는 아직 안 끝난 상태다. 방장이 골라야 하므로 "고르는 중" 에 남겨 둔다.
 * 그룹 홈 머리글이 "투표 중" 이 아니라 "고르는 중" 인 이유이기도 하다 — 동점은 표를 누르는
 * 단계가 아니라 방장이 고르는 단계다.
 *
 * resolved 를 따로 세우는 이유: 확정은 결과가 있는 것이고 no_winner·cancelled 는 아무 일도
 * 일어나지 않은 것이다. 한 통에 넣으면 다가올 약속이 취소된 것들 사이에 묻힌다.
 *
 * 그룹 홈(app/group/[id]/index.tsx)과 그룹 정보의 활동 요약이 함께 쓴다. 두 곳에서 각자
 * 필터를 쓰면 언젠가 한쪽만 고쳐진다.
 */
export function splitPlans(plans: PlanSummary[]) {
  return {
    open: plans.filter((plan) => plan.status === 'open' || plan.status === 'tie'),
    resolved: plans.filter((plan) => plan.status === 'resolved'),
    closed: plans.filter((plan) => plan.status === 'no_winner' || plan.status === 'cancelled'),
  };
}
