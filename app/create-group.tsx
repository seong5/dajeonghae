import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button, Field, Screen } from '@/components/ui';
import { useGroupStore } from '@/stores/groupStore';

export default function CreateGroupScreen() {
  const router = useRouter();
  const createGroup = useGroupStore((state) => state.createGroup);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async () => {
    setSaving(true);
    setError(null);
    try {
      const group = await createGroup(name, description);
      // 모달을 닫고 바로 그룹 안으로 들어간다.
      router.dismissTo({ pathname: '/group/[id]', params: { id: group.id } });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '그룹을 만들지 못했어요');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      scroll
      edges={['left', 'right', 'bottom']}
      footer={
        <Button
          label="만들기"
          size="lg"
          loading={saving}
          disabled={!name.trim()}
          onPress={() => void handleCreate()}
        />
      }
    >
      <Text className="pb-2 text-base leading-6 text-ink-muted">
        같이 정할 사람들을 모을 방이에요.{'\n'}
        만들고 나면 초대코드가 생겨요.
      </Text>

      <Field
        label="그룹 이름"
        value={name}
        onChangeText={setName}
        placeholder="예) 금요일 저녁 모임"
        maxLength={30}
        autoFocus
        error={error}
      />

      <Field
        label="한 줄 소개 (선택)"
        value={description}
        onChangeText={setDescription}
        placeholder="예) 매주 금요일에 만나는 사람들"
        maxLength={200}
        multiline
      />

      <View className="mt-2 rounded-2xl border border-surface-border bg-surface p-4">
        <Text className="text-xs leading-5 text-ink-subtle">
          인원 제한은 없어요. 만든 사람이 방장이 되고, 초대코드는 언제든 새로 만들 수 있어요.
        </Text>
      </View>
    </Screen>
  );
}
