import { useState } from 'react';
import { Alert, Text, View } from 'react-native';

import { Avatar, Button, EmptyState, Loading, Screen } from '@/components/ui';
import { BLOCKED_NAME } from '@/features/moderation';
import { useModerationStore } from '@/stores/moderationStore';

// ============================================================
// 차단한 사용자.
//
// 차단은 여기서만 풀 수 있다. 상대에게는 차단 사실이 보이지 않으므로
// (blocked_users 에 blocked_id 로 읽을 길이 없다) 푸는 쪽도 나뿐이다.
//
// 이름이 「차단한 사용자」로 나오는 줄은 차단 당시 이름을 못 남긴 옛 행이다.
// 새로 차단하면 nickname_snapshot 이 채워진다.
// ============================================================

export default function BlockedScreen() {
  const blocked = useModerationStore((state) => state.blocked);
  const loaded = useModerationStore((state) => state.loaded);
  const unblockUser = useModerationStore((state) => state.unblockUser);

  const [busy, setBusy] = useState<string | null>(null);

  const confirmUnblock = (userId: string, name: string) => {
    Alert.alert(`${name} 님의 차단을 풀까요?`, '이 분이 올린 후보와 이름이 다시 보여요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '차단 풀기',
        onPress: async () => {
          setBusy(userId);
          try {
            await unblockUser(userId);
          } catch (caught) {
            Alert.alert(
              '차단을 풀지 못했어요',
              caught instanceof Error ? caught.message : '잠시 뒤에 다시 시도해 주세요.',
            );
          } finally {
            setBusy(null);
          }
        },
      },
    ]);
  };

  if (!loaded) {
    return (
      <Screen edges={['left', 'right']}>
        <Loading />
      </Screen>
    );
  }

  if (blocked.length === 0) {
    return (
      <Screen edges={['left', 'right']}>
        <EmptyState
          emoji="🌿"
          title="차단한 분이 없어요"
          description={
            '모임에서 불편한 분이 있다면 멤버 목록에서 차단할 수 있어요.\n' +
            '차단해도 상대는 알 수 없어요.'
          }
        />
      </Screen>
    );
  }

  // className="gap-3 p-4" 가 여기 있었지만 Screen 의 scroll 가지가 그걸 무시해서
  // 한 번도 먹은 적이 없다. 이제 먹으므로 뺀다 — 두면 지금 보이는 여백(px-5)이 p-4 로
  // 바뀐다. 좁히고 싶어지면 그때 다시 넣으면 된다.
  return (
    <Screen scroll edges={['left', 'right']}>
      <Text className="text-[13px] leading-5 text-ink-muted">
        차단한 분이 올린 후보와 이름은 회원님께만 가려져요. 투표 결과는 그대로예요.
      </Text>

      <View className="overflow-hidden rounded-2xl border border-surface-border bg-surface">
        {blocked.map((row, index) => {
          const name = row.nickname ?? BLOCKED_NAME;
          return (
            <View
              key={row.id}
              className={`flex-row items-center gap-3 px-4 py-3 ${
                index === blocked.length - 1 ? '' : 'border-b border-surface-border'
              }`}
            >
              {/* uri 를 넘기지 않는다 — 차단한 사람의 사진은 보이지 않아야 한다. */}
              <Avatar nickname={name} size="md" />
              <Text className="flex-1 text-[15px] text-ink">{name}</Text>
              <Button
                label="차단 풀기"
                variant="ghost"
                loading={busy === row.id}
                onPress={() => confirmUnblock(row.id, name)}
              />
            </View>
          );
        })}
      </View>
    </Screen>
  );
}
