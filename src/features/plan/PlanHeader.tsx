import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CopyPill } from '@/components/CopyPill';
import { formatDateTime, formatTimeLeftSentence, isClosingSoon } from '@/lib/format';
import type { PlanOptionWithStats } from '@/stores/planStore';
import type { DecisionPlan } from '@/types/database';

// ============================================================
// 정하기 상세의 머리.
//
// 네비게이션 헤더를 끄고(app/_layout.tsx) 상태 색을 상태바까지 끌어올립니다.
// 골격은 그룹 홈(features/group/GroupHeader.tsx)과 같습니다.
//
// 다섯 상태가 한 라우트에서 그려지므로 머리도 다섯입니다. 색과 문구만 다르고 뼈대는
// 하나입니다 — 질문(제목)은 위 줄에, 답이나 지금 사정은 아래 큰 줄에.
//
//   [‹]  어디서 만날까            [⋯]
//   ✓ 정해졌어요
//   복다방
//   서울 도봉구 시루봉로 305   [주소 복사]
//
// 확정만 큰 줄이 32px 입니다. 나머지는 답이 아니라 상황 설명이라 24px 로 낮췄습니다.
// ============================================================

type Tone = 'accent' | 'brand' | 'plain';

interface ToneStyle {
  box: string;
  /** 뒤로·⋯ 아이콘과 상태 줄 아이콘 색 */
  icon: string;
  navTitle: string;
  status: string;
  headline: string;
  sub: string;
  bar: 'light' | 'dark';
}

const toneStyles: Record<Tone, ToneStyle> = {
  accent: {
    box: 'bg-accent-800',
    icon: '#D6F7EE',
    navTitle: 'text-white',
    status: 'text-accent-100',
    headline: 'text-white',
    sub: 'text-accent-100',
    bar: 'light',
  },
  brand: {
    box: 'bg-brand-500',
    icon: '#FFE4DC',
    navTitle: 'text-white',
    status: 'text-brand-100',
    headline: 'text-white',
    sub: 'text-brand-100',
    bar: 'light',
  },
  // 아무 일도 일어나지 않은 상태(못 정함·취소)를 짙은 색으로 칠하면 사고처럼 보인다.
  plain: {
    box: 'bg-surface border-b border-surface-border',
    icon: '#6B7280',
    navTitle: 'text-ink',
    status: 'text-ink-muted',
    headline: 'text-ink',
    sub: 'text-ink-muted',
    bar: 'dark',
  },
};

interface PlanHeaderProps {
  /** 아직 못 읽었으면 null — 상태를 모르는 채 색을 고르면 한 번 깜빡인다. */
  plan: DecisionPlan | null;
  winner?: PlanOptionWithStats | null;
  optionCount?: number;
  tiedCount?: number;
  isOwner?: boolean;
  onBack: () => void;
  /** 없으면 ⋯ 자체를 안 그린다. */
  onMenu?: () => void;
  onCopiedAddress?: () => void;
}

export function PlanHeader({
  plan,
  winner = null,
  optionCount = 0,
  tiedCount = 0,
  isOwner = false,
  onBack,
  onMenu,
  onCopiedAddress,
}: PlanHeaderProps) {
  const insets = useSafeAreaInsets();
  const spec = plan ? describeHeader(plan, winner, optionCount, tiedCount, isOwner) : null;
  const tone = toneStyles[spec?.tone ?? 'plain'];

  const address = winner ? (winner.road_address ?? winner.address) : null;
  const showAddressRow = spec?.tone === 'accent' && address !== null;

  return (
    <View className={`px-5 pb-6 ${tone.box}`} style={{ paddingTop: insets.top }}>
      <StatusBar style={tone.bar} />

      <View className="h-10 flex-row items-center gap-3">
        <Pressable onPress={onBack} hitSlop={12} accessibilityLabel="뒤로">
          <Ionicons name="chevron-back" size={22} color={tone.icon} />
        </Pressable>

        <Text className={`flex-1 text-[15px] font-semibold ${tone.navTitle}`} numberOfLines={1}>
          {plan?.title ?? ''}
        </Text>

        {onMenu ? (
          <Pressable onPress={onMenu} hitSlop={12} accessibilityRole="button" accessibilityLabel="더보기">
            <Ionicons name="ellipsis-horizontal" size={20} color={tone.icon} />
          </Pressable>
        ) : null}
      </View>

      {spec ? (
        <View className="gap-3 pt-2">
          <View className="flex-row items-center gap-1.5">
            <Ionicons name={spec.statusIcon} size={17} color={tone.icon} />
            <Text className={`text-sm font-bold ${tone.status}`}>{spec.status}</Text>
          </View>

          {spec.headline ? (
            <Text
              className={`font-extrabold ${tone.headline} ${
                spec.big ? 'text-[32px] leading-[37px] tracking-tight' : 'text-2xl leading-8'
              }`}
              numberOfLines={3}
            >
              {spec.headline}
            </Text>
          ) : null}

          {showAddressRow ? (
            <View className="flex-row items-center gap-2.5">
              <Text className={`flex-1 text-sm ${tone.sub}`} numberOfLines={2}>
                {address}
              </Text>
              <CopyPill
                value={address!}
                label="주소 복사"
                copiedLabel="복사됐어요"
                tone="accent"
                onCopied={() => onCopiedAddress?.()}
              />
            </View>
          ) : spec.sub ? (
            <Text className={`text-sm leading-5 ${tone.sub}`}>{spec.sub}</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

interface HeaderSpec {
  tone: Tone;
  statusIcon: keyof typeof Ionicons.glyphMap;
  status: string;
  /** 답이나 지금 사정. 없으면 상태 줄 + 설명만 남는다. */
  headline: string | null;
  sub: string | null;
  /** 확정만 32px. */
  big: boolean;
}

/**
 * 상태마다 무엇을 크게 말할지.
 *
 * 문구와 판정은 이 화면에 있던 StatusBanner 의 것을 그대로 옮긴 것입니다 — 배너를 없앤 것이지
 * 말을 바꾼 게 아닙니다.
 */
function describeHeader(
  plan: DecisionPlan,
  winner: PlanOptionWithStats | null,
  optionCount: number,
  tiedCount: number,
  isOwner: boolean,
): HeaderSpec {
  switch (plan.status) {
    case 'open': {
      const soon = isClosingSoon(plan.closes_at);
      return {
        tone: 'brand',
        statusIcon: soon ? 'alert-circle-outline' : 'time-outline',
        status: soon ? '곧 마감돼요' : '고르는 중',
        headline: formatTimeLeftSentence(plan.closes_at),
        sub: plan.meet_at ? `${formatDateTime(plan.meet_at)}에 만나요` : null,
        big: false,
      };
    }

    case 'tie':
      return {
        tone: 'brand',
        statusIcon: 'git-compare-outline',
        status: '동점이에요',
        headline: isOwner ? '방장님이 골라 주세요' : '방장님이 고르는 중이에요',
        sub: isOwner
          ? `${tiedCount}개가 공동 1위예요. 동점인 후보 중에서만 고를 수 있어요.`
          : `${tiedCount}개가 공동 1위예요. 방장만 고를 수 있어요.`,
        big: false,
      };

    case 'resolved':
      return {
        tone: 'accent',
        statusIcon: 'checkmark',
        status: '정해졌어요',
        // 확정된 후보를 아직 못 읽었을 수도 있다. 그때는 질문이라도 크게 둔다.
        headline: winner?.title ?? plan.title,
        sub: null,
        big: true,
      };

    case 'no_winner':
      return {
        tone: 'plain',
        statusIcon: 'help-circle-outline',
        status: '못 정했어요',
        headline: null,
        // 사유는 후보가 남아 있는지로 갈린다. DB 의 resolve_plan() 과 같은 갈림길.
        sub:
          optionCount === 0
            ? '후보가 하나도 없이 마감됐어요.'
            : '확정 기준을 넘긴 후보가 없었어요.',
        big: false,
      };

    case 'cancelled':
      return {
        tone: 'plain',
        statusIcon: 'close-circle-outline',
        status: '취소됐어요',
        headline: null,
        // 취소한 사람을 저장하지 않으므로 주체 없이 쓴다.
        sub: '이 정하기는 취소됐어요.',
        big: false,
      };
  }
}
