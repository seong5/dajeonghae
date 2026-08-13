import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Text, View } from 'react-native';

import { Avatar, Button, Card, Field, Screen } from '@/components/ui';
import { describePushAvailability } from '@/hooks/usePushRegistration';
import { disableFixtures, enableFixtures, fixtureMode } from '@/lib/fixtures';
import { useAuthStore } from '@/stores/authStore';
import { useEventStore } from '@/stores/eventStore';
import { useGroupStore } from '@/stores/groupStore';
import { useNotificationStore } from '@/stores/notificationStore';

export default function ProfileScreen() {
  const profile = useAuthStore((state) => state.profile);
  const myId = useAuthStore((state) => state.session?.user.id);
  const signOut = useAuthStore((state) => state.signOut);
  const updateNickname = useAuthStore((state) => state.updateNickname);

  const [editing, setEditing] = useState(false);
  const [nickname, setNickname] = useState(profile?.nickname ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fixturesOn, setFixturesOn] = useState(fixtureMode.enabled);

  const push = describePushAvailability();

  // 목업을 켜고 끈 뒤엔 이미 떠 있는 화면들도 새로 읽어야 바로 반영된다.
  const toggleFixtures = async () => {
    if (fixtureMode.enabled) {
      disableFixtures();
    } else if (myId) {
      enableFixtures(myId);
    }
    setFixturesOn(fixtureMode.enabled);

    await Promise.all([
      useGroupStore.getState().fetchGroups(),
      useEventStore.getState().fetchMonth(new Date()),
      useNotificationStore.getState().fetchNotifications(),
    ]).catch(() => undefined);
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await updateNickname(nickname);
      setEditing(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '이름을 바꾸지 못했어요');
    } finally {
      setSaving(false);
    }
  };

  const confirmSignOut = () => {
    Alert.alert('로그아웃할까요?', '다시 카카오로 로그인하면 그대로 돌아올 수 있어요.', [
      { text: '취소', style: 'cancel' },
      { text: '로그아웃', style: 'destructive', onPress: () => void signOut() },
    ]);
  };

  return (
    <Screen scroll>
      <Card>
        <View className="items-center gap-3 py-2">
          <Avatar nickname={profile?.nickname} uri={profile?.avatar_url} size="lg" />

          {editing ? (
            <View className="w-full gap-3">
              <Field
                label="이름"
                value={nickname}
                onChangeText={setNickname}
                maxLength={20}
                autoFocus
                hint="그룹 멤버들에게 보이는 이름이에요"
                error={error}
              />
              <View className="flex-row gap-2">
                <Button
                  label="취소"
                  variant="ghost"
                  className="flex-1"
                  onPress={() => {
                    setEditing(false);
                    setNickname(profile?.nickname ?? '');
                    setError(null);
                  }}
                />
                <Button
                  label="저장"
                  className="flex-1"
                  loading={saving}
                  onPress={() => void handleSave()}
                />
              </View>
            </View>
          ) : (
            <>
              <Text className="text-xl font-bold text-ink">{profile?.nickname ?? '친구'}</Text>
              <Button
                label="이름 바꾸기"
                variant="ghost"
                onPress={() => {
                  setNickname(profile?.nickname ?? '');
                  setEditing(true);
                }}
              />
            </>
          )}
        </View>
      </Card>

      <Card>
        <View className="gap-2">
          <View className="flex-row items-center gap-2">
            <Ionicons
              name={push.available ? 'notifications-outline' : 'notifications-off-outline'}
              size={18}
              color={push.available ? '#22C3A0' : '#9CA3AF'}
            />
            <Text className="text-base font-semibold text-ink">알림</Text>
          </View>

          <Text className="text-sm leading-5 text-ink-muted">
            {push.available
              ? '새 후보 · 마감 임박 · 최종 확정, 이 세 가지만 알려 드려요. 투표할 때마다 울리지는 않아요.'
              : push.reason}
          </Text>
        </View>
      </Card>

      {__DEV__ ? (
        <Card>
          <View className="gap-2">
            <View className="flex-row items-center gap-2">
              <Ionicons name="flask-outline" size={18} color="#9CA3AF" />
              <Text className="text-base font-semibold text-ink">개발용 목업 데이터</Text>
            </View>

            <Text className="text-sm leading-5 text-ink-muted">
              투표 7상태 · 캘린더 겹침 · 알림함을 실제 데이터 없이 볼 수 있어요.
              {'\n'}읽기만 목업이라 저장은 되지 않아요.
            </Text>

            <Button
              label={fixturesOn ? '목업 끄기' : '목업 켜기'}
              variant="secondary"
              onPress={() => void toggleFixtures()}
            />
          </View>
        </Card>
      ) : null}

      <Button label="로그아웃" variant="danger" onPress={confirmSignOut} />
    </Screen>
  );
}
