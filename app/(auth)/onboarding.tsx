import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui';
import { useOnboardingStore } from '@/stores/onboardingStore';

// ============================================================
// 온보딩 3장 (와이어프레임 13).
//
// 문제 → 해결 → 결과 순서로, 서비스가 없애려는 상황을 먼저 보여 준다.
// 각 장의 목업은 실제 화면 조각을 흉내 낸 것이지 재사용 컴포넌트가 아니다.
// 진짜 컴포넌트를 끌어다 쓰면 데이터가 필요해지고, 나중에 그 화면을 고칠 때
// 온보딩까지 딸려 깨진다. 여기서는 그림으로 둔다.
// ============================================================

const PAGES = [
  {
    key: 'problem',
    title: '“아무거나…\n다 좋아…”',
    description: '그러다 아무것도 안 정해지고\n약속은 흐지부지되죠.',
  },
  {
    key: 'solution',
    title: '후보 올리고,\n좋아요 싫어요만',
    description: '누구나 후보를 올리고 한 번씩 누르면 돼요.\n마감 시각이 되면 자동으로 정해져요.',
  },
  {
    key: 'result',
    title: '정해지면\n캘린더까지',
    description: '확정된 약속은 그룹 캘린더에 바로 올라가요.\n따로 옮겨 적을 필요 없어요.',
  },
] as const;

export default function OnboardingScreen() {
  const { width } = useWindowDimensions();
  const complete = useOnboardingStore((state) => state.complete);

  const listRef = useRef<FlatList>(null);
  const [index, setIndex] = useState(0);

  const isLast = index === PAGES.length - 1;

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / width);
    if (next !== index) setIndex(next);
  };

  const handleNext = () => {
    if (isLast) {
      void complete();
      return;
    }
    listRef.current?.scrollToOffset({ offset: (index + 1) * width, animated: true });
  };

  return (
    <SafeAreaView className="flex-1 bg-surface-sunken">
      {/* 마지막 장에는 건너뛰기가 없다. 자리는 남겨 둬야 장을 넘길 때 안 흔들린다. */}
      <View className="h-9 justify-center px-5">
        {isLast ? null : (
          <Pressable
            onPress={() => void complete()}
            hitSlop={12}
            accessibilityRole="button"
            className="self-end"
          >
            <Text className="text-[15px] text-ink-subtle">건너뛰기</Text>
          </Pressable>
        )}
      </View>

      <FlatList
        ref={listRef}
        data={PAGES}
        keyExtractor={(page) => page.key}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        renderItem={({ item, index: pageIndex }) => (
          <View style={{ width }} className="flex-1 justify-center gap-9 px-5">
            {pageIndex === 0 ? <ChatMockup /> : null}
            {pageIndex === 1 ? <VoteMockup /> : null}
            {pageIndex === 2 ? <CalendarMockup /> : null}

            <View className="gap-3">
              <Text className="text-display font-bold text-ink">{item.title}</Text>
              <Text className="text-base leading-7 text-ink-muted">{item.description}</Text>
            </View>
          </View>
        )}
      />

      <View className="gap-5 px-5 pb-7 pt-2">
        <View className="flex-row justify-center gap-2">
          {PAGES.map((page, dotIndex) => (
            <View
              key={page.key}
              className={`h-2 rounded-full ${
                dotIndex === index ? 'w-[22px] bg-brand-500' : 'w-2 bg-brand-200'
              }`}
            />
          ))}
        </View>

        <Button label={isLast ? '시작하기' : '다음'} size="lg" onPress={handleNext} />
      </View>
    </SafeAreaView>
  );
}

/** 1장 — 정해지지 않는 대화 */
function ChatMockup() {
  return (
    <View className="gap-3 rounded-3xl bg-brand-50 px-5 py-6">
      <Bubble side="left">금요일에 뭐 할까?</Bubble>
      <Bubble side="right">아무거나~</Bubble>
      <Bubble side="left">난 다 좋아</Bubble>
      <Bubble side="right">…</Bubble>
      <Text className="mt-1.5 self-center text-[13px] text-ink-subtle">
        그래서 아무것도 안 정해짐
      </Text>
    </View>
  );
}

function Bubble({ side, children }: { side: 'left' | 'right'; children: string }) {
  const isLeft = side === 'left';

  return (
    <View
      className={`max-w-[74%] px-3.5 py-3 ${
        isLeft
          ? 'self-start rounded-2xl rounded-bl border border-surface-border bg-surface'
          : 'self-end rounded-2xl rounded-br bg-brand-100'
      }`}
    >
      <Text className={`text-[15px] ${isLeft ? 'text-ink' : 'text-brand-800'}`}>{children}</Text>
    </View>
  );
}

/** 2장 — 후보에 좋아요/싫어요 */
function VoteMockup() {
  return (
    <View className="gap-2.5 rounded-3xl bg-brand-50 px-[18px] py-5">
      <VoteCard title="연남 서서갈비" likes={3} dislikes={0} myVote="like" />
      <VoteCard title="연남 소곱창" likes={2} dislikes={1} myVote="dislike" />
    </View>
  );
}

function VoteCard({
  title,
  likes,
  dislikes,
  myVote,
}: {
  title: string;
  likes: number;
  dislikes: number;
  myVote: 'like' | 'dislike';
}) {
  const likePicked = myVote === 'like';

  return (
    <View className="gap-2.5 rounded-2xl border border-surface-border bg-surface p-3.5">
      <Text className="text-[15px] font-bold text-ink">{title}</Text>

      <View className="flex-row gap-2">
        <View
          className={`h-9 flex-1 flex-row items-center justify-center gap-1.5 rounded-xl ${
            likePicked ? 'bg-brand-500' : 'border border-surface-border'
          }`}
        >
          <Ionicons
            name={likePicked ? 'heart' : 'heart-outline'}
            size={14}
            color={likePicked ? '#FFFFFF' : '#898F9A'}
          />
          <Text
            className={`text-sm font-semibold ${likePicked ? 'text-white' : 'text-ink-subtle'}`}
          >
            {likes}
          </Text>
        </View>

        <View
          className={`h-9 flex-1 items-center justify-center rounded-xl ${
            likePicked ? 'border border-surface-border' : 'bg-brand-100'
          }`}
        >
          <Text
            className={`text-sm font-semibold ${likePicked ? 'text-ink-subtle' : 'text-brand-800'}`}
          >
            {dislikes}
          </Text>
        </View>
      </View>
    </View>
  );
}

/** 3장 — 확정이 캘린더로 */
function CalendarMockup() {
  return (
    <View className="gap-3.5 rounded-3xl bg-accent-100 px-[18px] py-5">
      <View className="flex-row items-center gap-2.5 rounded-2xl border border-accent-300 bg-surface p-4">
        <Ionicons name="checkmark" size={20} color="#118069" />
        <Text className="flex-1 text-base font-bold text-ink">연남 서서갈비</Text>
        <View className="rounded-full bg-accent-100 px-2.5 py-1">
          <Text className="text-xs font-semibold text-accent-700">최종</Text>
        </View>
      </View>

      <Ionicons name="arrow-down" size={22} color="#118069" style={{ alignSelf: 'center' }} />

      <View className="flex-row gap-3 rounded-2xl border border-accent-300 bg-surface p-4">
        <View className="w-[3px] rounded-sm bg-accent-500" />
        <View className="flex-1 gap-1">
          <Text className="text-[13px] font-semibold text-accent-700">
            8월 15일 (토) 19:00 – 21:00
          </Text>
          <Text className="text-[15px] font-bold text-ink">연남 서서갈비</Text>
        </View>
      </View>
    </View>
  );
}
