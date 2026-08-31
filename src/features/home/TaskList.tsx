import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import { formatTimeLeftSentence } from '@/lib/format';

import type { HomeTask, TaskKind } from './tasks';

// ============================================================
// 내가 할 일.
//
// 그룹 구분 없이 한 리스트입니다 — 어느 그룹인지는 부제로 말해 주면 되고, 그룹별로 나누면
// "지금 눌러야 할 게 몇 개인가" 라는 이 섹션의 질문이 흐려집니다.
//
// 행 전체가 하나의 터치 대상이고 오른쪽 버튼은 그 안의 View 입니다. 둘 다 같은 곳(정하기
// 상세)으로 가는데 대상을 둘로 나누면 실수만 늘어납니다.
// ============================================================

export interface KindStyle {
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  box: string;
  sub: string;
  button: string;
  buttonText: string;
  /** 한 줄 카드의 좁은 알약에 들어갈 짧은 말 */
  label: string;
  /** 히어로 카드의 풀폭 버튼에 들어갈 온전한 말 */
  cta: string;
}

export const styleByKind: Record<TaskKind, KindStyle> = {
  vote: {
    icon: 'time-outline',
    iconColor: '#B9351A',
    box: 'bg-brand-50',
    sub: 'text-brand-700',
    button: 'bg-brand-500',
    buttonText: 'text-white',
    label: '투표',
    cta: '투표하기',
  },
  suggest: {
    icon: 'add-circle-outline',
    iconColor: '#B9351A',
    box: 'bg-brand-50',
    sub: 'text-brand-700',
    button: 'bg-brand-500',
    buttonText: 'text-white',
    label: '올리기',
    cta: '후보 올리기',
  },
  // 동점은 방장이 결단해야 하는 상태라 한 단계 진한 색으로 구별한다.
  pick: {
    icon: 'warning-outline',
    iconColor: '#932E19',
    box: 'bg-brand-100',
    sub: 'text-brand-800',
    button: 'bg-brand-100',
    buttonText: 'text-brand-800',
    label: '고르기',
    cta: '내가 고르기',
  },
};

export function TaskList({
  tasks,
  onPress,
}: {
  tasks: HomeTask[];
  onPress: (task: HomeTask) => void;
}) {
  return (
    <View className="overflow-hidden rounded-2xl border border-surface-border bg-surface">
      {tasks.map((task, index) => (
        <TaskRow
          key={task.planId}
          task={task}
          last={index === tasks.length - 1}
          onPress={() => onPress(task)}
        />
      ))}
    </View>
  );
}

function TaskRow({ task, last, onPress }: { task: HomeTask; last: boolean; onPress: () => void }) {
  const style = styleByKind[task.kind];

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${task.title} ${style.label}`}
      className={`flex-row items-center gap-3 px-4 py-[15px] active:bg-surface-sunken ${
        last ? '' : 'border-b border-surface-border'
      }`}
    >
      <View className={`h-9 w-9 items-center justify-center rounded-xl ${style.box}`}>
        <Ionicons name={style.icon} size={17} color={style.iconColor} />
      </View>

      <View className="flex-1 gap-[3px]">
        <Text className="text-[15px] font-semibold text-ink" numberOfLines={1}>
          {task.title}
        </Text>
        <Text className={`text-xs ${style.sub}`} numberOfLines={1}>
          {task.groupName} · {describe(task)}
        </Text>
      </View>

      <View className={`h-9 items-center justify-center rounded-[10px] px-3.5 ${style.button}`}>
        <Text className={`text-[13px] font-semibold ${style.buttonText}`}>{style.label}</Text>
      </View>
    </Pressable>
  );
}

export function describe(task: HomeTask): string {
  if (task.kind === 'pick') return '동점이라 골라 주세요';
  if (task.kind === 'suggest') return '아직 후보가 없어요';
  return formatTimeLeftSentence(task.closesAt);
}
