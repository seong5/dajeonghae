import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, Text, View } from 'react-native';

import { Avatar, Button, Card, Field, Screen } from '@/components/ui';
import { usePickImage } from '@/hooks/usePickImage';
import { describePushAvailability } from '@/hooks/usePushRegistration';
import { disableFixtures, enableFixtures, fixtureMode } from '@/lib/fixtures';
import { PRIVACY_URL, TERMS_URL, openLegal, openSupportMail } from '@/lib/legal';
import { useAuthStore } from '@/stores/authStore';
import { useEventStore } from '@/stores/eventStore';
import { useGroupStore, type GroupQuota } from '@/stores/groupStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useOnboardingStore } from '@/stores/onboardingStore';

export default function ProfileScreen() {
  const router = useRouter();
  const profile = useAuthStore((state) => state.profile);
  const email = useAuthStore((state) => state.session?.user.email);
  const myId = useAuthStore((state) => state.session?.user.id);
  const signOut = useAuthStore((state) => state.signOut);
  const deleteAccount = useAuthStore((state) => state.deleteAccount);
  const updateNickname = useAuthStore((state) => state.updateNickname);
  const updateAvatar = useAuthStore((state) => state.updateAvatar);
  const removeAvatar = useAuthStore((state) => state.removeAvatar);

  const quota = useGroupStore((state) => state.quota);
  const fetchQuota = useGroupStore((state) => state.fetchQuota);

  useEffect(() => {
    void fetchQuota();
  }, [fetchQuota]);

  const [editing, setEditing] = useState(false);
  const [nickname, setNickname] = useState(profile?.nickname ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fixturesOn, setFixturesOn] = useState(fixtureMode.enabled);
  const [deleting, setDeleting] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);

  const pickImage = usePickImage();
  const resetOnboarding = useOnboardingStore((state) => state.reset);

  const push = describePushAvailability();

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
    // 지금은 이메일+비밀번호 로그인이다. 카카오를 붙이면 이 문구도 같이 고칠 것.
    Alert.alert('로그아웃할까요?', '다시 로그인하면 그대로 돌아올 수 있어요.', [
      { text: '취소', style: 'cancel' },
      { text: '로그아웃', style: 'destructive', onPress: () => void signOut() },
    ]);
  };

  // ── 프로필 대표 이미지 ──────────────────────────────────
  //
  // 한 장이 모든 그룹에 똑같이 보인다. profiles.avatar_url 이 사용자당 컬럼
  // 하나라 그룹별로 다르게 둘 수 없고, 그게 의도한 동작이다.
  const pickAvatar = () => {
    if (fixtureMode.enabled) {
      // 목업은 읽기 전용인데 이 동작은 실제로 파일을 올린다.
      Alert.alert('목업 모드예요', '사진 바꾸기는 목업을 끈 뒤에 해 주세요.');
      return;
    }

    const actions: Parameters<typeof Alert.alert>[2] = [
      { text: '앨범에서 고르기', onPress: () => void runPickAvatar('library') },
      { text: '카메라로 찍기', onPress: () => void runPickAvatar('camera') },
    ];

    if (profile?.avatar_url) {
      actions.push({ text: '사진 지우기', style: 'destructive', onPress: () => void runRemoveAvatar() });
    }
    actions.push({ text: '취소', style: 'cancel' });

    Alert.alert('프로필 사진', '같은 모임에 있는 분들에게 이 사진이 보여요.', actions);
  };

  const runPickAvatar = async (from: 'library' | 'camera') => {
    if (avatarBusy) return;

    const picked = await pickImage(from);
    if (!picked) return;

    setAvatarBusy(true);
    try {
      await updateAvatar(picked.base64);
    } catch (caught) {
      Alert.alert('앗', caught instanceof Error ? caught.message : '사진을 바꾸지 못했어요');
    } finally {
      setAvatarBusy(false);
    }
  };

  const runRemoveAvatar = async () => {
    if (avatarBusy) return;
    setAvatarBusy(true);
    try {
      await removeAvatar();
    } catch (caught) {
      Alert.alert('앗', caught instanceof Error ? caught.message : '사진을 지우지 못했어요');
    } finally {
      setAvatarBusy(false);
    }
  };

  // 되돌릴 수 없어서 두 번 묻는다. 첫 번째는 "정말?", 두 번째에서 무엇이 지워지고
  // 무엇이 남는지 구체적으로 알려 준다 — 모임이 사라지는 줄 알고 망설이는 게
  // 가장 흔한 오해라서다.
  const confirmDeleteAccount = () => {
    if (fixtureMode.enabled) {
      // 목업은 읽기 전용인데 이 호출만은 진짜 계정을 지운다.
      Alert.alert('목업 모드예요', '회원 탈퇴는 목업을 끈 뒤에 해 주세요.');
      return;
    }

    Alert.alert('정말 탈퇴할까요?', '계정과 프로필이 지워지고 되돌릴 수 없어요.', [
      { text: '취소', style: 'cancel' },
      { text: '계속', style: 'destructive', onPress: showDeleteDetail },
    ]);
  };

  const showDeleteDetail = () => {
    Alert.alert(
      '탈퇴하면 이렇게 돼요',
      '· 계정·프로필·알림 기록과 내가 누른 표가 지워져요\n' +
        '· 내 개인 일정도 지워져요\n' +
        '· 모임과 정하기는 남고, 만든 사람만 「알 수 없음」이 돼요\n' +
        '· 방장인 모임은 가장 먼저 들어온 분에게 넘어가요\n' +
        '· 나 혼자인 모임은 함께 사라져요',
      [
        { text: '취소', style: 'cancel' },
        { text: '탈퇴하기', style: 'destructive', onPress: () => void runDeleteAccount() },
      ],
    );
  };

  const runDeleteAccount = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await deleteAccount();
      // 성공하면 status 가 signedOut 이 되어 로그인 화면으로 넘어간다.
      // 이 화면은 곧 언마운트되므로 따로 안내를 띄우지 않는다.
    } catch (caught) {
      setDeleting(false);
      Alert.alert('탈퇴하지 못했어요', caught instanceof Error ? caught.message : '잠시 후 다시 시도해 주세요.');
    }
  };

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
      useGroupStore.getState().fetchQuota(),
      useEventStore.getState().fetchMonth(new Date()),
      useNotificationStore.getState().fetchNotifications(),
    ]).catch(() => undefined);
  };

  return (
    <Screen scroll>
      <Text className="pb-1 text-display font-bold text-ink" accessibilityRole="header">마이페이지</Text>

      <View className="items-center gap-3.5 py-2">
        <Pressable
          onPress={pickAvatar}
          disabled={avatarBusy}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={profile?.avatar_url ? '프로필 사진 바꾸기' : '프로필 사진 등록하기'}
          className="items-center gap-1.5"
        >
          <View>
            <Avatar nickname={profile?.nickname} uri={profile?.avatar_url} size="lg" />

            {/* 누를 수 있다는 걸 알려 주는 표식. 사진이 있으면 사진을 가리지 않게 모서리에 둔다. */}
            <View className="absolute -bottom-0.5 -right-0.5 h-6 w-6 items-center justify-center rounded-full border-2 border-surface bg-brand-500">
              <Ionicons name={avatarBusy ? 'ellipsis-horizontal' : 'camera'} size={12} color="#FFFFFF" />
            </View>
          </View>

          <Text className="text-[12px] text-ink-subtle">
            {avatarBusy ? '사진을 올리는 중…' : '눌러서 사진 바꾸기'}
          </Text>
        </Pressable>

        {editing ? (
          <View className="w-full gap-1.5">
            <View className="flex-row gap-2">
              <View className="flex-1">
                <Field
                  value={nickname}
                  onChangeText={setNickname}
                  maxLength={20}
                  autoFocus
                  error={error}
                  // 라벨도 placeholder 도 없으면 스크린리더에 이름 없는 입력칸이 된다.
                  accessibilityLabel="이름"
                />
              </View>
              <Button label="저장" loading={saving} onPress={() => void handleSave()} />
            </View>

            <View className="flex-row items-center justify-between">
              <Pressable
                onPress={() => {
                  setEditing(false);
                  setNickname(profile?.nickname ?? '');
                  setError(null);
                }}
                accessibilityRole="button"
                accessibilityLabel="이름 바꾸기 취소"
                // 12px 글자라 hitSlop 8 로는 32px 뿐이다.
                hitSlop={14}
              >
                <Text className="text-xs text-ink-muted">취소</Text>
              </Pressable>
              <Text className="text-xs text-ink-subtle">{nickname.length} / 20</Text>
            </View>
          </View>
        ) : (
          <>
            <Pressable
              onPress={() => {
                setNickname(profile?.nickname ?? '');
                setEditing(true);
              }}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="이름 바꾸기"
              className="flex-row items-center gap-2"
            >
              <Text className="text-xl font-bold text-ink">{profile?.nickname ?? '친구'}</Text>
              <Ionicons name="create-outline" size={17} color="#898F9A" />
            </Pressable>

            {email ? <Text className="text-[13px] text-ink-subtle">{email}</Text> : null}
          </>
        )}
      </View>

      <NotificationStatus available={push.available} reason={push.reason} />

      {/* quota 가 null 이면 "0개" 가 아니라 "못 셌다" 다 — 아무것도 그리지 않는다. */}
      {quota ? <GroupQuotaStatus quota={quota} /> : null}

      <View className="overflow-hidden rounded-2xl border border-surface-border bg-surface">
        <MenuRow
          label="알림 설정"
          onPress={() => void Linking.openSettings()}
          last={false}
        />
        <MenuRow
          label="차단한 사용자"
          onPress={() => router.push('/blocked')}
          last={false}
        />
        {/* App Store 지침 1.2 는 UGC 앱에 개발자 연락처 게시를 요구한다. */}
        <MenuRow label="문의하기" onPress={openSupportMail} last={false} />
        <MenuRow
          label="이용약관"
          onPress={TERMS_URL ? () => openLegal(TERMS_URL) : undefined}
          last={false}
        />
        <MenuRow
          label="개인정보 처리방침"
          onPress={PRIVACY_URL ? () => openLegal(PRIVACY_URL) : undefined}
          last={false}
        />
        <MenuRow
          label={deleting ? '탈퇴하는 중…' : '회원 탈퇴'}
          onPress={deleting ? undefined : confirmDeleteAccount}
          destructive
          last
        />
      </View>

      {__DEV__ ? (
        <Card>
          <View className="gap-2">
            <View className="flex-row items-center gap-2">
              <Ionicons name="flask-outline" size={18} color="#898F9A" />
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

            {/* 온보딩은 기기당 한 번만 뜬다. 다시 보려면 플래그를 지우고
                로그아웃까지 해야 한다 — 게이트가 "로그인 전" 에만 열리기 때문. */}
            <Button
              label="온보딩 다시 보기"
              variant="ghost"
              onPress={() => {
                Alert.alert('온보딩을 다시 볼까요?', '로그아웃되고 온보딩 첫 장으로 갑니다.', [
                  { text: '취소', style: 'cancel' },
                  {
                    text: '다시 보기',
                    onPress: async () => {
                      await resetOnboarding();
                      await signOut();
                    },
                  },
                ]);
              }}
            />
          </View>
        </Card>
      ) : null}

      <Button label="로그아웃" variant="danger" onPress={confirmSignOut} className="mt-2" />
    </Screen>
  );
}

/** 알림을 받을 수 있는 상태인지. 못 받으면 이유를 알려 준다. */
function NotificationStatus({ available, reason }: { available: boolean; reason?: string }) {
  if (available) {
    return (
      <Card>
        <View className="flex-row items-center gap-3.5">
          <View className="h-10 w-10 items-center justify-center rounded-xl bg-accent-100">
            <Ionicons name="notifications-outline" size={19} color="#118069" />
          </View>
          <View className="flex-1 gap-0.5">
            <Text className="text-[15px] font-semibold text-ink">알림 받는 중</Text>
            <Text className="text-[13px] text-ink-muted">
              마감 임박·확정 소식을 보내 드려요
            </Text>
          </View>
        </View>
      </Card>
    );
  }

  return (
    <View className="rounded-2xl border border-brand-200 bg-brand-100 p-4">
      <View className="flex-row items-center gap-3.5">
        <View className="h-10 w-10 items-center justify-center rounded-xl bg-brand-50">
          <Ionicons name="notifications-off-outline" size={19} color="#932E19" />
        </View>
        <View className="flex-1 gap-0.5">
          <Text className="text-[15px] font-semibold text-brand-800">알림이 꺼져 있어요</Text>
          <Text className="text-[13px] leading-5 text-brand-800 opacity-90">
            {reason ?? '기기 설정에서 켜 주세요'}
          </Text>
        </View>
      </View>
    </View>
  );
}

/**
 * 내가 만든 그룹이 몇 개인지.
 *
 * NotificationStatus 와 같은 골격이다 — 평소엔 차분한 Card, 다 차면 코랄 경고.
 * 성격이 같기 때문이다: 평소엔 굳이 볼 일 없고, 어긋났을 때만 중요해진다.
 *
 * 숫자만 두면 "홈엔 그룹이 3개인데 왜 1이지?" 가 된다 — 초대로 들어온 그룹은
 * 세지 않기 때문이다. 그 말을 항상 같이 둔다.
 */
function GroupQuotaStatus({ quota }: { quota: GroupQuota }) {
  const left = Math.max(quota.allowed - quota.used, 0);

  if (left > 0) {
    return (
      <Card>
        <View className="flex-row items-center gap-3.5">
          <View className="h-10 w-10 items-center justify-center rounded-xl bg-accent-100">
            <Ionicons name="people-outline" size={19} color="#118069" />
          </View>
          <View className="flex-1 gap-0.5">
            <Text className="text-[15px] font-semibold text-ink">
              내가 만든 그룹 {quota.used}/{quota.allowed}
            </Text>
            <Text className="text-[13px] leading-5 text-ink-muted">
              그룹을 {left}개 더 만들 수 있어요.{'\n'}
              초대로 들어온 그룹은 개수에 안 들어가요.
            </Text>
          </View>
        </View>
      </Card>
    );
  }

  // 문구는 create-group 의 초과 Alert 와 같은 말을 쓴다 — 두 곳에서 같은 안내를 듣게.
  return (
    <View className="rounded-2xl border border-brand-200 bg-brand-100 p-4">
      <View className="flex-row items-center gap-3.5">
        <View className="h-10 w-10 items-center justify-center rounded-xl bg-brand-50">
          <Ionicons name="people-outline" size={19} color="#932E19" />
        </View>
        <View className="flex-1 gap-0.5">
          <Text className="text-[15px] font-semibold text-brand-800">
            그룹을 {quota.allowed}개 다 만들었어요
          </Text>
          <Text className="text-[13px] leading-5 text-brand-800 opacity-90">
            안 쓰는 그룹을 지우면 새로 만들 수 있어요.
          </Text>
        </View>
      </View>
    </View>
  );
}

function MenuRow({
  label,
  onPress,
  last,
  destructive = false,
}: {
  label: string;
  onPress?: () => void;
  last: boolean;
  /** 되돌릴 수 없는 동작. 평범한 메뉴와 섞여 잘못 눌리지 않게 색으로 구분한다. */
  destructive?: boolean;
}) {
  const disabled = !onPress;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      className={`flex-row items-center gap-2.5 px-4 py-4 ${
        last ? '' : 'border-b border-surface-border'
      } ${disabled ? '' : 'active:bg-surface-sunken'}`}
    >
      <Text
        className={`flex-1 text-[15px] ${
          disabled ? 'text-ink-subtle' : destructive ? 'text-brand-600' : 'text-ink'
        }`}
      >
        {label}
      </Text>
      <Ionicons name="chevron-forward" size={17} color="#898F9A" />
    </Pressable>
  );
}
