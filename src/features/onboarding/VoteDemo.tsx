import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';

/**
 * 2장 — 후보에 좋아요/싫어요.
 *
 * 세 장 중 이 장만 데모 면이 surface-sunken 이다. 문제(brand-50)와 결과(accent-100)
 * 사이에서 **실제 앱 화면처럼 보여야 하는 장**이라 화면 배경색을 그대로 쓴다.
 * 그래서 이 시트에만 테두리가 있다 — 배경과 같은 색이라 경계가 없으면 면이 안 보인다.
 *
 * 카드가 넷인 것은 넷째가 잘리게 하려는 것이다. 좋아요는 채워진 코랄, 싫어요는
 * brand-100 — **내가 누른 쪽이 채워진다**는 규칙을 온보딩에서 미리 학습시킨다.
 */
export function VoteDemo() {
  return (
    <View
      // 읽을 글이 아니라 **그림**이다. 그대로 두면 스크린리더가 안의 글자를 전부 읽어
      // 버려서, 정작 옆에 있는 진짜 설명 문구에 닿기까지 한참이 걸린다.
      // (같은 처리가 onboarding.tsx 의 「건너뛰기」에도 있다.)
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="flex-1 gap-2.5 rounded-t-3xl border border-b-0 border-surface-border bg-surface-sunken px-4 pt-[18px]"
    >
      <Deadline />

      <OptionCard title="연남 서서갈비" likes={3} dislikes={0} myVote="like" />
      <OptionCard title="연남 소곱창" likes={2} dislikes={1} myVote="dislike" />
      <OptionCard title="망원 곱창집" likes={1} dislikes={0} myVote={null} />
      <OptionCard title="합정 국수집" likes={0} dislikes={0} myVote={null} />
    </View>
  );
}

/** 마감이 다가온다는 것과 몇 명이 눌렀는지 — 서두를 이유를 한 줄로 보여 준다. */
function Deadline() {
  return (
    <View className="h-[38px] flex-row items-center gap-2 rounded-xl bg-brand-50 px-3.5">
      <Ionicons name="time-outline" size={15} color="#B9351A" />
      <Text className="flex-1 text-[13px] font-semibold text-brand-700">마감 2시간 전</Text>
      <Text className="text-[12.5px] text-ink-muted">4명 중 3명 투표</Text>
    </View>
  );
}

function OptionCard({
  title,
  likes,
  dislikes,
  myVote,
}: {
  title: string;
  likes: number;
  dislikes: number;
  /** null 이면 아직 안 누른 후보 — 양쪽 다 비어 있다. */
  myVote: 'like' | 'dislike' | null;
}) {
  const likePicked = myVote === 'like';
  const dislikePicked = myVote === 'dislike';

  return (
    <View className="gap-[11px] rounded-2xl border border-surface-border bg-surface px-[15px] py-3.5">
      <Text className="text-[15.5px] font-bold text-ink">{title}</Text>

      <View className="flex-row gap-2.5">
        <View
          className={`h-10 flex-1 flex-row items-center justify-center gap-[7px] rounded-xl ${
            likePicked ? 'bg-brand-500' : 'border border-surface-border bg-surface-sunken'
          }`}
        >
          <Ionicons
            name={likePicked ? 'heart' : 'heart-outline'}
            size={15}
            color={likePicked ? '#FFFFFF' : '#6B7280'}
          />
          <Text
            className={`text-sm ${likePicked ? 'font-bold text-white' : 'text-ink-muted'}`}
          >
            {likes}
          </Text>
        </View>

        <View
          className={`h-10 flex-1 items-center justify-center rounded-xl ${
            dislikePicked ? 'bg-brand-100' : 'border border-surface-border bg-surface-sunken'
          }`}
        >
          <Text
            className={`text-sm ${
              dislikePicked ? 'font-semibold text-brand-800' : 'text-ink-muted'
            }`}
          >
            {dislikes}
          </Text>
        </View>
      </View>
    </View>
  );
}
