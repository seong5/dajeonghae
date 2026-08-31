import { Pressable, Text, View } from 'react-native';

import { describe, styleByKind } from './TaskList';
import type { HomeTask } from './tasks';

// ============================================================
// 가장 급한 할 일 한 장.
//
// 홈이 던지는 질문이 "지금 눌러야 할 게 있나" 라서, 목록의 맨 앞 하나만 카드로 키웁니다.
// 정렬은 마감이 가까운 순(planStore.fetchMyTasks)이라 여기 서는 것은 늘 가장 급한 것입니다.
//
// 진행률을 아바타가 아니라 막대로 그리는 이유: 사람 얼굴을 늘어놓으면 "몇 명이 남았나" 를
// 세어야 하지만, 막대는 숫자를 안 읽어도 진행 정도가 먼저 들어옵니다.
// ============================================================

export function TaskHero({ task, onPress }: { task: HomeTask; onPress: () => void }) {
  const style = styleByKind[task.kind];

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${task.title} ${style.cta}`}
      className="gap-[11px] overflow-hidden rounded-[18px] border-[1.5px] border-brand-400 bg-surface px-[15px] py-3.5 active:opacity-90"
    >
      <View className="flex-row items-center gap-[7px]">
        <View className="h-[7px] w-[7px] rounded-full bg-brand-500" />
        {/* brand-500 은 흰 배경에서 본문 대비에 못 미친다 — 읽어야 하는 글자라 700 을 쓴다. */}
        <Text className="text-[12.5px] font-bold text-brand-700">{describe(task)}</Text>
        <View className="flex-1" />
        <Text className="text-[11.5px] text-ink-subtle" numberOfLines={1}>
          {task.groupName}
        </Text>
      </View>

      <Text className="text-[18.5px] font-extrabold text-ink" numberOfLines={1}>
        {task.title}
      </Text>

      {task.votes ? <VoteProgress {...task.votes} /> : null}

      <View className={`h-11 items-center justify-center rounded-xl ${style.button}`}>
        <Text className={`text-[15.5px] font-semibold ${style.buttonText}`}>{style.cta}</Text>
      </View>
    </Pressable>
  );
}

/** 참여율 막대. 분모가 0 인 경우는 호출 전에 걸러진다 (tasks.ts). */
function VoteProgress({ voterCount, memberCount }: { voterCount: number; memberCount: number }) {
  const ratio = Math.min(voterCount / memberCount, 1);

  return (
    <View className="gap-1.5">
      <View className="h-[5px] overflow-hidden rounded-full bg-brand-100">
        {/* 폭은 비율이라 className 으로 못 적는다 — 여기만 style 로 준다. */}
        <View className="h-full rounded-full bg-brand-500" style={{ width: `${ratio * 100}%` }} />
      </View>
      <Text className="text-[11.5px] text-ink-muted">
        {memberCount}명 중 {voterCount}명 투표했어요
      </Text>
    </View>
  );
}
