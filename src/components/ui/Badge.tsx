import { Text, View } from 'react-native';

import { assertNever } from '@/lib/exhaustive';
import type { PlanStatus } from '@/types/database';

type Tone = 'brand' | 'accent' | 'neutral' | 'warning';

interface BadgeProps {
  label: string;
  tone?: Tone;
}

const toneClasses: Record<Tone, { box: string; text: string }> = {
  brand: { box: 'bg-brand-50', text: 'text-brand-700' },
  accent: { box: 'bg-accent-100', text: 'text-accent-700' },
  neutral: { box: 'bg-surface-sunken border border-surface-border', text: 'text-ink-muted' },
  warning: { box: 'bg-brand-100', text: 'text-brand-800' },
};

export function Badge({ label, tone = 'neutral' }: BadgeProps) {
  const classes = toneClasses[tone];
  return (
    <View className={`self-start rounded-full px-2.5 py-1 ${classes.box}`}>
      <Text className={`text-xs font-semibold ${classes.text}`}>{label}</Text>
    </View>
  );
}

/** 정하기 상태를 사람이 읽는 말로. */
export function planStatusBadge(status: PlanStatus): { label: string; tone: Tone } {
  switch (status) {
    case 'open':
      return { label: '정하는 중', tone: 'brand' };
    case 'resolved':
      return { label: '정해졌어요', tone: 'accent' };
    case 'tie':
      return { label: '동점', tone: 'warning' };
    case 'no_winner':
      return { label: '못 정했어요', tone: 'neutral' };
    case 'cancelled':
      return { label: '취소됨', tone: 'neutral' };

    // 서버가 상태를 늘려도 배지 하나 때문에 화면이 죽지 않게.
    default:
      assertNever(status);
      return { label: '알 수 없음', tone: 'neutral' };
  }
}

export function PlanStatusBadge({ status }: { status: PlanStatus }) {
  const { label, tone } = planStatusBadge(status);
  return <Badge label={label} tone={tone} />;
}
