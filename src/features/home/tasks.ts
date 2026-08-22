import type { GroupSummary } from '@/stores/groupStore';
import type { OpenPlan } from '@/stores/planStore';

// ============================================================
// 무엇이 「내가 할 일」인가.
//
// 스토어가 아니라 여기 두는 이유: 동점은 그 그룹의 방장인지 봐야 하는데, 그건 groupStore 의
// role 입니다. 스토어끼리 물리게 하는 대신 순수 함수로 빼서 화면 옆에 뒀습니다.
// ============================================================

export type TaskKind = 'vote' | 'suggest' | 'pick';

export interface HomeTask {
  planId: string;
  groupId: string;
  groupName: string;
  title: string;
  kind: TaskKind;
  closesAt: string;
  /**
   * 참여 현황 — 히어로 카드의 진행률 막대가 쓴다.
   *
   * null 은 "아무도 안 눌렀다" 가 아니라 "모른다" 다 (plan_vote_progress 를 못 읽은 경우).
   * 그때 화면은 막대를 아예 그리지 않는다.
   */
  votes: { voterCount: number; memberCount: number } | null;
}

export function toTasks(plans: OpenPlan[], groups: GroupSummary[]): HomeTask[] {
  const roleByGroup = new Map(groups.map((group) => [group.id, group.role]));

  return plans.flatMap((plan): HomeTask[] => {
    const base = {
      planId: plan.id,
      groupId: plan.group_id,
      groupName: plan.group?.name ?? '',
      title: plan.title,
      closesAt: plan.closes_at,
      // 분모가 0 이면 막대가 뜻을 잃는다 — 그때도 "모른다" 쪽으로 둔다.
      votes:
        plan.progress && plan.progress.member_count > 0
          ? {
              voterCount: plan.progress.voter_count,
              memberCount: plan.progress.member_count,
            }
          : null,
    };

    // 동점은 방장만 풀 수 있다. 멤버는 기다리는 것 말고 할 수 있는 게 없어서 할 일이 아니다.
    if (plan.status === 'tie') {
      return roleByGroup.get(plan.group_id) === 'owner' ? [{ ...base, kind: 'pick' }] : [];
    }

    // progress 를 못 읽었으면 내가 눌렀는지 알 수 없다. 모르는 채로 "할 일" 이라고 하지 않는다.
    if (!plan.progress || plan.progress.i_voted) return [];

    // 후보가 하나도 없는데 「투표」라고 적으면 거짓말이다. 그때 할 일은 후보를 올리는 것이다.
    return [{ ...base, kind: plan.progress.option_count === 0 ? 'suggest' : 'vote' }];
  });
}
