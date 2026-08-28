import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';

import { GroupAvatar } from '@/components/GroupAvatar';
import { Button, Field, Screen } from '@/components/ui';
import { usePickImage, type PickedImage } from '@/hooks/usePickImage';
import { GroupQuotaError, useGroupStore } from '@/stores/groupStore';

export default function CreateGroupScreen() {
  const router = useRouter();
  const createGroup = useGroupStore((state) => state.createGroup);
  const updateGroupImage = useGroupStore((state) => state.updateGroupImage);
  const fetchQuota = useGroupStore((state) => state.fetchQuota);
  const quota = useGroupStore((state) => state.quota);
  const pickImage = usePickImage();

  // 몇 개나 만들었는지 미리 알려 준다. 못 읽으면 그 줄만 빠지고 만들기는 그대로다.
  useEffect(() => {
    void fetchQuota();
  }, [fetchQuota]);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 사진은 선택이다. 고르면 base64 를 들고 있다가 그룹이 생긴 뒤에 올린다 —
  // Storage 정책이 경로 첫 칸(group_id)으로 방장을 판정하므로, id 가 나오기 전에는
  // 올릴 곳이 없다. 미리보기는 로컬 uri 로 보여 준다.
  const [image, setImage] = useState<PickedImage | null>(null);

  const pickGroupImage = async () => {
    const picked = await pickImage('library');
    if (picked) setImage(picked);
  };

  const handleCreate = async () => {
    setSaving(true);
    setError(null);
    try {
      const group = await createGroup(name, description);

      // 그룹은 이미 만들어졌다. 사진만 실패하면 그룹까지 되돌리지 않고 알려만 준다 —
      // 되돌리는 쪽이 훨씬 더 잃는다.
      if (image) {
        try {
          await updateGroupImage(group.id, image.base64);
        } catch {
          Alert.alert('그룹은 만들어졌어요', '사진만 못 올렸어요. 그룹 설정에서 다시 넣어 주세요.');
        }
      }

      // 모달을 닫고 바로 그룹 안으로 들어간다.
      router.dismissTo({ pathname: '/group/[id]', params: { id: group.id } });
    } catch (caught) {
      // 개수 상한은 이름 문제가 아니다. 이름 입력칸 아래 빨간 글씨로 붙이면
      // 이름을 고치려 들게 되므로, 무엇을 해야 하는지까지 알려 주는 Alert 로 뺀다.
      if (caught instanceof GroupQuotaError) {
        Alert.alert(
          `그룹을 ${quota?.allowed ?? 5}개 다 만들었어요`,
          '안 쓰는 그룹을 지우면 새로 만들 수 있어요.\n초대로 들어온 그룹은 개수에 안 들어가요.',
        );
        return;
      }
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

      <Pressable
        onPress={() => void pickGroupImage()}
        disabled={saving}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={image ? '모임 사진 바꾸기' : '모임 사진 고르기'}
        className="flex-row items-center gap-3.5 pb-1"
      >
        <View>
          {/* 이름을 적는 동안 이니셜이 따라 바뀐다 — 사진을 안 넣으면 이 모습으로 남는다. */}
          <GroupAvatar name={name} uri={image?.uri} size="lg" />

          <View className="absolute -bottom-0.5 -right-0.5 h-6 w-6 items-center justify-center rounded-full border-2 border-surface bg-brand-500">
            <Ionicons name="camera" size={12} color="#FFFFFF" />
          </View>
        </View>

        <Text className="text-[13px] text-ink-muted">
          {image ? '사진 바꾸기' : '모임 사진 넣기 (선택)'}
        </Text>
      </Pressable>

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
          그룹 인원에는 제한이 없어요. 만든 사람이 방장이 되고, 초대코드는 언제든 새로 만들 수
          있어요.{'\n'}
          직접 만들 수 있는 그룹은 {quota?.allowed ?? 5}개까지예요 — 초대로 들어온 그룹은 개수에
          안 들어가요.
          {quota ? ` (지금 ${quota.used}개)` : ''}
        </Text>
      </View>
    </Screen>
  );
}
