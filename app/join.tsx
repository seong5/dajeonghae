import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';

import { Button, Field, Screen } from '@/components/ui';
import { useGroupStore } from '@/stores/groupStore';

export default function JoinScreen() {
  const router = useRouter();
  const joinByCode = useGroupStore((state) => state.joinByCode);

  // 초대 링크(dajeonghae://join?code=ABC123)로 들어오면 코드가 미리 채워진다.
  const { code: linkCode } = useLocalSearchParams<{ code?: string }>();

  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (linkCode) setCode(linkCode.toUpperCase());
  }, [linkCode]);

  const handleJoin = async () => {
    setJoining(true);
    setError(null);
    try {
      const group = await joinByCode(code);
      router.dismissTo({ pathname: '/group/[id]', params: { id: group.id } });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '참여하지 못했어요');
    } finally {
      setJoining(false);
    }
  };

  return (
    <Screen
      scroll
      edges={['left', 'right', 'bottom']}
      footer={
        <Button
          label="참여하기"
          size="lg"
          loading={joining}
          disabled={code.trim().length !== 6}
          onPress={() => void handleJoin()}
        />
      }
    >
      <Text className="pb-2 text-base leading-6 text-ink-muted">
        친구에게 받은 6자리 초대코드를 넣어 주세요.
      </Text>

      <Field
        label="초대코드"
        value={code}
        onChangeText={(text) => setCode(text.toUpperCase().slice(0, 6))}
        placeholder="ABC234"
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={6}
        autoFocus
        error={error}
        hint="헷갈리기 쉬운 0, O, 1, I 는 쓰지 않아요"
      />
    </Screen>
  );
}
