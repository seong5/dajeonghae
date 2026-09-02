import { Text, View } from 'react-native';

import { Card, PlanStatusBadge } from '@/components/ui';
import { maskedTitle } from '@/features/moderation';
import { formatDateTime, formatTimeLeftSentence } from '@/lib/format';
import { useModerationStore } from '@/stores/moderationStore';
import type { PlanSummary } from '@/stores/planStore';

// ============================================================
// 고르는 중 / 지난 것들 한 줄.
//
// 확정 카드가 "답" 이라면 이쪽은 "질문" 입니다. 제목과 상태, 그리고 한 줄짜리 사정만
// 보여 주고 나머지는 열어서 봅니다.
//
// 만든 사람을 차단했으면 **제목만** 가립니다. 행을 통째로 감추면 그 정하기에
// 투표할 길이 없어져 결과에서 배제되는데, 차단은 내 시야를 정리하는 것이지
// 모임의 결정에서 빠지는 것이 아닙니다 (moderationStore 머리말).
// ============================================================

interface PlanRowProps {
  plan: PlanSummary;
  onPress: () => void;
  /** 지난 것들. 제목을 낮추고 마감 시각만 남긴다. */
  muted?: boolean;
}

export function PlanRow({ plan, onPress, muted = false }: PlanRowProps) {
  const blocked = useModerationStore((state) => state.isBlocked(plan.created_by));

  return (
    <Card onPress={onPress}>
      <View className="gap-2">
        <View className="flex-row items-center gap-2">
          <Text
            className={`flex-1 text-base font-bold ${
              muted || blocked ? 'text-ink-muted' : 'text-ink'
            }`}
            numberOfLines={2}
          >
            {maskedTitle(plan.title, blocked, '정하기')}
          </Text>
          <PlanStatusBadge status={plan.status} />
        </View>

        <Text className="text-[13px] text-ink-muted">{describe(plan, muted)}</Text>
      </View>
    </Card>
  );
}

/**
 * 한 줄로 지금 사정을 말해 준다.
 *
 * 동점은 남은 시간을 말해 봐야 소용이 없다 — 마감은 이미 지났고 방장이 고르기 전에는
 * 아무 일도 일어나지 않는다. 그래서 시간 대신 "누가 무얼 해야 하는지" 를 적는다.
 */
function describe(plan: PlanSummary, muted: boolean): string {
  if (muted) return `${formatDateTime(plan.closes_at)} 마감`;
  if (plan.status === 'tie') return '방장님이 고르면 정해져요';

  const left = formatTimeLeftSentence(plan.closes_at);
  // progress 는 부가 정보다. 못 읽었으면 후보 수만 빼고 남은 시간은 그대로 말한다.
  return plan.progress ? `후보 ${plan.progress.option_count}개 · ${left}` : left;
}
