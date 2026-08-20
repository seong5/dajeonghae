import { Text, View } from 'react-native';

import { Avatar } from '@/components/ui';
import { formatShortDay, formatTime } from '@/lib/format';
import type { PlanOptionWithStats } from '@/stores/planStore';

/**
 * 어떻게 정해졌는지 — 후보별 좋아요를 막대로.
 *
 * 막대 폭은 최다 득표를 기준으로 한 상대값입니다. 절대값(멤버 수 대비)으로 하면 다들
 * 한두 표씩만 받은 정하기에서 막대가 전부 바닥에 깔려 순위가 안 읽힙니다.
 *
 * 싫어요는 여기 안 나옵니다. 확정된 뒤에는 "누가 이겼나" 가 궁금한 것이고, 숫자 두 개를
 * 나란히 두면 막대가 무엇의 비율인지 흐려집니다.
 */
export function ResultBars({
  options,
  winnerId,
  closesAt,
}: {
  options: PlanOptionWithStats[];
  winnerId: string | null;
  closesAt: string;
}) {
  if (options.length === 0) return null;

  const most = Math.max(...options.map((option) => option.likes));

  // 이긴 후보를 맨 위로, 나머지는 득표 많은 순으로.
  // "좋아요가 0표면 싫어요가 가장 적은 후보" 경로로 확정되면 이긴 후보가 최다 득표가
  // 아닐 수 있다(resolution.sql). 그래서 정렬만으로는 1등이 위로 오지 않는다.
  const ordered = [...options].sort((a, b) => {
    if (a.id === winnerId) return -1;
    if (b.id === winnerId) return 1;
    return b.likes - a.likes;
  });

  return (
    <View className="gap-3">
      <View className="flex-row items-center gap-2">
        <Text className="text-sm font-bold text-ink" accessibilityRole="header">
          투표 결과
        </Text>
        <View className="flex-1" />
        <Text className="text-[12.5px] text-ink-muted">
          {formatShortDay(closesAt)} {formatTime(closesAt)} 마감
        </Text>
      </View>

      <View className="gap-2.5">
        {ordered.map((option) => (
          <ResultRow key={option.id} option={option} won={option.id === winnerId} most={most} />
        ))}
      </View>
    </View>
  );
}

function ResultRow({
  option,
  won,
  most,
}: {
  option: PlanOptionWithStats;
  won: boolean;
  most: number;
}) {
  const ratio = most > 0 ? option.likes / most : 0;

  return (
    <View className="gap-[7px]">
      <View className="flex-row items-center gap-2">
        <Avatar size="sm" nickname={option.creator?.nickname} uri={option.creator?.avatar_url} />
        <Text
          className={`flex-1 text-[14.5px] ${won ? 'font-bold text-ink' : 'text-ink-muted'}`}
          numberOfLines={1}
        >
          {option.title}
        </Text>
        <Text
          className={`text-sm font-semibold ${won ? 'font-bold text-accent-800' : 'text-ink-muted'}`}
        >
          {option.likes}
        </Text>
      </View>

      {/* 0표는 채움을 안 그린다 — 폭 0 짜리 둥근 막대가 점처럼 남는다. */}
      <View className="h-2 overflow-hidden rounded-full bg-surface-border">
        {ratio > 0 ? (
          <View
            className={`h-full rounded-full ${won ? 'bg-accent-500' : 'bg-ink-subtle'}`}
            style={{ width: `${ratio * 100}%` }}
          />
        ) : null}
      </View>
    </View>
  );
}
