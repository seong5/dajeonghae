import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import { Avatar } from '@/components/ui';
import { maskedTitle } from '@/features/moderation';
import {
  formatRelativeDay,
  formatTicketDate,
  formatTime,
  formatWeekday,
} from '@/lib/format';
import type { MemberWithProfile } from '@/stores/groupStore';
import { useModerationStore } from '@/stores/moderationStore';
import type { PlanSummary } from '@/stores/planStore';

import { Numerals } from './Numerals';
import { planMeetAt } from './splitPlans';

// ============================================================
// 정해진 것 — 확정된 정하기 한 장.
//
// 두 칸으로 나뉩니다. 민트 띠에 「언제」, 흰 칸에 「어디서 · 누구와」.
// 그룹에 들어와 가장 먼저 궁금한 것이라 본문 맨 위에 섭니다.
//
// 상태 배지("정해졌어요")는 달지 않습니다 — 민트 테두리와 체크 표시가 이미 확정을
// 말하고 있고, 오른쪽 「이틀 뒤」 꼬리표와 나란히 두면 서로를 흐립니다.
//
// 만든 사람을 차단했을 때 가리는 것은 **정하기 제목뿐**입니다. 확정된 장소와
// 시각은 그대로 둡니다 — 이건 모임이 함께 내린 결정이고, 언제 어디서 만나는지는
// 차단과 상관없이 알아야 합니다. 차단은 내 시야를 정리하는 것이지 약속에서
// 빠지는 것이 아닙니다.
// ============================================================

interface ConfirmedCardProps {
  plan: PlanSummary;
  members: MemberWithProfile[] | undefined;
  onPress: () => void;
}

export function ConfirmedCard({ plan, members, onPress }: ConfirmedCardProps) {
  // 그룹 홈이 「정해진 것 / 지난 것들」을 가르는 값과 같은 함수여야 한다 (splitPlans.ts).
  const meetAt = planMeetAt(plan);

  const blocked = useModerationStore((state) => state.isBlocked(plan.created_by));
  const title = maskedTitle(plan.title, blocked, '정하기');

  // datetime 은 후보 제목이 곧 날짜 문자열이라 머리와 겹친다. 그때는 플랜 제목을 쓴다.
  const what =
    plan.kind === 'datetime'
      ? title
      : (plan.confirmed?.place_name ?? plan.confirmed?.title ?? title);

  const address = plan.confirmed?.road_address ?? plan.confirmed?.address ?? null;
  // 지난 약속의 꼬리표는 앞일처럼 민트로 두지 않는다.
  const past = meetAt ? new Date(meetAt).getTime() < Date.now() : false;
  // 시각이 없으면 제목이 민트 띠로 올라간다. 그때 아래에 또 쓰면 같은 말이 두 번이다.
  const showWhat = meetAt !== null || what !== title;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="overflow-hidden rounded-2xl border border-accent-300 bg-surface active:opacity-70"
    >
      {/* ── 언제 ─────────────────────────────────────── */}
      <View className="flex-row items-center gap-2.5 bg-accent-100/55 px-4 py-3.5">
        <Ionicons name="checkmark" size={17} color="#118069" />

        {meetAt ? (
          <View className="flex-1 flex-row items-baseline gap-2">
            <Numerals className="text-[19px] text-accent-700">{formatTicketDate(meetAt)}</Numerals>
            <Text className="text-[13px] font-semibold text-accent-700">
              {formatWeekday(meetAt)} · {formatTime(meetAt)}
            </Text>
          </View>
        ) : (
          // 시각을 아무도 정하지 않은 확정도 있다(장소만 고른 경우). 그때는 제목이 머리다.
          <Text className="flex-1 text-[15px] font-bold text-accent-700" numberOfLines={1}>
            {title}
          </Text>
        )}

        {meetAt ? (
          <View className="rounded-full bg-surface px-2.5 py-1">
            <Text
              className={`text-[11px] font-semibold ${past ? 'text-ink-muted' : 'text-accent-700'}`}
            >
              {formatRelativeDay(meetAt)}
            </Text>
          </View>
        ) : null}
      </View>

      {/* ── 어디서 · 누구와 ──────────────────────────── */}
      <View className="flex-row items-center gap-3 px-4 py-4">
        <View className="flex-1 gap-1">
          {showWhat ? (
            <Text className="text-base font-bold text-ink" numberOfLines={1}>
              {what}
            </Text>
          ) : null}
          {address ? (
            <Text
              className={
                showWhat ? 'text-[12.5px] text-ink-muted' : 'text-base font-bold text-ink'
              }
              numberOfLines={1}
            >
              {address}
            </Text>
          ) : null}
        </View>

        <FaceStack members={members} />
      </View>
    </Pressable>
  );
}

/** 흰 테두리로 겹쳐 놓은 얼굴들. 첫 얼굴은 겹치는 게 없으니 테두리도 없다. */
function FaceStack({ members }: { members: MemberWithProfile[] | undefined }) {
  if (!members || members.length === 0) return null;

  return (
    <View className="flex-row">
      {members.slice(0, 3).map((member, index) => (
        <View
          key={member.user_id}
          className={index === 0 ? '' : '-ml-2 rounded-full border-2 border-surface'}
        >
          <Avatar size="sm" nickname={member.profile?.nickname} uri={member.profile?.avatar_url} />
        </View>
      ))}
    </View>
  );
}
