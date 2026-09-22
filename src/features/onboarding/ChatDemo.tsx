import { Text, View } from 'react-native';

/**
 * 1장 — 정해지지 않는 대화.
 *
 * 말풍선이 아홉 개인 것은 **아래로 잘리게 하려는 것**이다. 화면에 다 안 들어가고
 * 버튼 뒤로 흘러야 "이 대화가 계속된다" 가 읽힌다. 예전에는 네 개만 두고
 * "그래서 아무것도 안 정해짐" 이라는 캡션으로 설명했는데, 잘림이 그 일을 대신하므로
 * 캡션을 뺐다. **줄이면 잘리지 않아 의도가 사라진다.**
 */
export function ChatDemo() {
  return (
    <View
      // 읽을 글이 아니라 **그림**이다. 그대로 두면 스크린리더가 안의 글자를 전부 읽어
      // 버려서, 정작 옆에 있는 진짜 설명 문구에 닿기까지 한참이 걸린다.
      // (같은 처리가 onboarding.tsx 의 「건너뛰기」에도 있다.)
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="flex-1 gap-3 rounded-t-3xl bg-brand-50 px-[18px] pt-[22px]"
    >
      <Bubble side="left">금요일에 뭐 할까?</Bubble>
      <Bubble side="right">아무거나~</Bubble>
      <Bubble side="left">난 다 좋아</Bubble>
      <Ellipsis />
      <Bubble side="left">그럼 각자 알아서…?</Bubble>
      <Bubble side="right">ㅇㅇ 담에 보자</Bubble>
      <Bubble side="left">아니 그럼 언제 봐…</Bubble>
      <Bubble side="right">담주?</Bubble>
      <Bubble side="left">난 담주 토요일 빼고 다 돼</Bubble>
    </View>
  );
}

function Bubble({ side, children }: { side: 'left' | 'right'; children: string }) {
  const isLeft = side === 'left';

  return (
    <View
      className={`max-w-[78%] px-3.5 py-2.5 ${
        isLeft
          ? 'self-start rounded-2xl rounded-bl-[5px] border border-surface-border bg-surface'
          : 'self-end rounded-2xl rounded-br-[5px] bg-brand-200'
      }`}
    >
      <Text className={`text-[14.5px] ${isLeft ? 'text-ink' : 'text-brand-900'}`}>{children}</Text>
    </View>
  );
}

/**
 * 대답이 끊긴 자리. 다른 말풍선보다 한 톤 옅고(brand-100) 폭을 내용에 맞춘다 —
 * 할 말이 없다는 것 자체가 내용이라 넓게 두면 안 된다.
 */
function Ellipsis() {
  return (
    <View className="self-end rounded-2xl rounded-br-[5px] bg-brand-100 px-[15px] py-2.5">
      <Text className="text-[14.5px] text-brand-800" style={{ letterSpacing: 3 }}>
        ···
      </Text>
    </View>
  );
}
