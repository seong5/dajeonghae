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

/**
 * 확정된 정하기의 「약속 시각」.
 *
 * confirm_plan_option 과 같은 규칙이다 — datetime 은 meet_at 이 늘 비어 있고 이긴 후보의
 * starts_at 이 약속 시각이다.
 *
 * null 은 "모른다" 가 아니라 **"시간이라는 개념이 없다"** 이다. 메뉴만 정하는 정하기가
 * 그렇고, 그때는 서버도 events 행을 만들지 않는다
 * (20260811054759_resolution.sql 의 「시간을 알 수 없으면 일정은 만들지 않는다」).
 *
 * ConfirmedCard 가 화면에 「언제」를 그릴 때 쓰는 값과 **반드시 같아야 한다.** 카드가 앞일로
 * 그리는 것과 목록이 앞일로 분류하는 것이 어긋나면 지난 약속이 민트색으로 남는다.
 */
export function planMeetAt(plan: PlanSummary): string | null {
  return plan.kind === 'datetime' ? (plan.confirmed?.starts_at ?? plan.meet_at) : plan.meet_at;
}

/**
 * 확정된 것들을 **시간**으로 다시 나눈다. splitPlans 가 상태로 나눈 resolved 를 받는다.
 *
 * ※ splitPlans 자체에 넣지 않은 이유: 그룹 정보 화면(app/group/[id]/settings.tsx)이
 *   splitPlans 로 활동 요약 **개수**를 센다. 거기서 「확정 N건」은 지난 약속까지 포함한
 *   전체여야 하므로, 시간으로 가르는 일은 그룹 홈만 하는 별도 단계로 둔다.
 *
 * upcoming 의 정렬이 「다가오는 순」인 것이 이 함수의 요점이다. fetchPlans 가 주는 순서는
 * closes_at 내림차순이라, 그대로 쓰면 **오늘 확정한 다음 달 여행이 내일 저녁 약속보다 위에
 * 온다.** 그룹에 들어와 궁금한 것은 내일 쪽이다.
 *
 * 시간 없는 확정을 upcoming 뒤에 붙이는 이유: 「언제」가 없으니 다가온다고 말할 수 없지만,
 * 그룹이 내린 결정이라 버릴 수도 없다. 지났다고 할 근거도 없으므로 past 로 내리지 않는다.
 */
export function splitConfirmedByTime(resolved: PlanSummary[]) {
  const now = Date.now();
  const time = (value: string | null) => (value ? new Date(value).getTime() : null);

  const upcoming: PlanSummary[] = [];
  const undated: PlanSummary[] = [];
  const past: PlanSummary[] = [];

  for (const plan of resolved) {
    const meetAt = time(planMeetAt(plan));
    if (meetAt === null) undated.push(plan);
    else if (meetAt < now) past.push(plan);
    else upcoming.push(plan);
  }

  upcoming.sort((a, b) => time(planMeetAt(a))! - time(planMeetAt(b))!);
  undated.sort((a, b) => (time(b.closes_at) ?? 0) - (time(a.closes_at) ?? 0));
  // 지난 확정은 「끝난 시각」으로 줄 세운다. 이 목록은 무산·취소와 한 섹션에서 섞이는데,
  // 그것들에는 약속 시각이 없어 closes_at 이 유일한 공통 기준이다.
  past.sort((a, b) => (time(planMeetAt(b)) ?? 0) - (time(planMeetAt(a)) ?? 0));

  return { upcoming: [...upcoming, ...undated], past };
}

/** 「지난 것들」 한 섹션에서 지난 확정과 무산·취소를 함께 줄 세우는 기준. */
export function planEndedAt(plan: PlanSummary): number {
  const value = planMeetAt(plan) ?? plan.closes_at;
  return value ? new Date(value).getTime() : 0;
}
