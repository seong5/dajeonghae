import { Ionicons } from '@expo/vector-icons';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, Share, Text, View } from 'react-native';

import { Avatar, Badge, Button, Card, Field, Screen } from '@/components/ui';
import { useAuthStore } from '@/stores/authStore';
import { useGroupStore, type MemberWithProfile } from '@/stores/groupStore';

// ============================================================
// 그룹 설정(방장) / 그룹 정보(멤버).
//
// 와이어프레임 15a·15b 는 사실상 같은 화면의 권한 2변주라 한 파일에 둔다.
// 나누면 멤버 리스트 마크업이 통째로 복제된다.
//
// 파괴적 동작 3종(내보내기·방장 넘기기·삭제)은 전부 Alert 확인을 거친다.
// ============================================================

export default function GroupSettingsScreen() {
  const router = useRouter();
  const { id: groupId } = useLocalSearchParams<{ id: string }>();

  const myId = useAuthStore((state) => state.session?.user.id);
  const group = useGroupStore((state) => state.getGroup(groupId));
  const members = useGroupStore((state) => state.membersByGroup[groupId]);
  const fetchMembers = useGroupStore((state) => state.fetchMembers);
  const updateGroup = useGroupStore((state) => state.updateGroup);
  const kickMember = useGroupStore((state) => state.kickMember);
  const transferOwnership = useGroupStore((state) => state.transferOwnership);
  const deleteGroup = useGroupStore((state) => state.deleteGroup);
  const leaveGroup = useGroupStore((state) => state.leaveGroup);
  const rotateInviteCode = useGroupStore((state) => state.rotateInviteCode);

  const isOwner = group?.role === 'owner';

  const [name, setName] = useState(group?.name ?? '');
  const [description, setDescription] = useState(group?.description ?? '');
  const [saving, setSaving] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void fetchMembers(groupId).catch(() => undefined);
    }, [groupId, fetchMembers]),
  );

  const dirty = group ? name !== group.name || description !== (group.description ?? '') : false;

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await updateGroup(groupId, { name, description });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '바꾸지 못했어요');
    } finally {
      setSaving(false);
    }
  };

  const handleShare = async () => {
    if (!group) return;
    await Share.share({
      message:
        `${group.name} 에 초대할게요!\n` +
        `초대코드: ${group.invite_code}\n` +
        `dajeonghae://join?code=${group.invite_code}`,
    });
  };

  const handleRotate = () => {
    Alert.alert('초대코드를 새로 만들까요?', '지금 코드는 더 이상 쓸 수 없게 돼요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '새로 만들기',
        onPress: async () => {
          setRotating(true);
          try {
            await rotateInviteCode(groupId);
          } catch (caught) {
            Alert.alert('앗', caught instanceof Error ? caught.message : '실패했어요');
          } finally {
            setRotating(false);
          }
        },
      },
    ]);
  };

  const handleKick = (member: MemberWithProfile) => {
    const nickname = member.profile?.nickname ?? '이 멤버';
    Alert.alert(`${nickname}님을 내보낼까요?`, '다시 들어오려면 초대코드가 필요해요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '내보내기',
        style: 'destructive',
        onPress: async () => {
          try {
            await kickMember(groupId, member.user_id);
          } catch (caught) {
            Alert.alert('앗', caught instanceof Error ? caught.message : '실패했어요');
          }
        },
      },
    ]);
  };

  const handleTransfer = (member: MemberWithProfile) => {
    const nickname = member.profile?.nickname ?? '이 멤버';
    Alert.alert(
      `${nickname}님에게 방장을 넘길까요?`,
      '넘기고 나면 나는 일반 멤버가 돼요. 되돌리려면 새 방장이 다시 넘겨 줘야 해요.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '넘기기',
          style: 'destructive',
          onPress: async () => {
            try {
              await transferOwnership(groupId, member.user_id);
            } catch (caught) {
              Alert.alert('앗', caught instanceof Error ? caught.message : '실패했어요');
            }
          },
        },
      ],
    );
  };

  const handleDelete = () => {
    Alert.alert(
      '그룹을 삭제할까요?',
      '정하기·후보·일정이 전부 사라지고 되돌릴 수 없어요.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '삭제',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteGroup(groupId);
              router.dismissTo('/');
            } catch (caught) {
              Alert.alert('앗', caught instanceof Error ? caught.message : '실패했어요');
            }
          },
        },
      ],
    );
  };

  const handleLeave = () => {
    Alert.alert('그룹에서 나갈까요?', '다시 들어오려면 초대코드가 필요해요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '나가기',
        style: 'destructive',
        onPress: async () => {
          try {
            await leaveGroup(groupId);
            router.dismissTo('/');
          } catch (caught) {
            Alert.alert('앗', caught instanceof Error ? caught.message : '실패했어요');
          }
        },
      },
    ]);
  };

  const list = members ?? [];

  return (
    <Screen
      edges={['left', 'right', 'bottom']}
      footer={
        isOwner ? (
          <Button label="그룹 삭제" variant="danger" onPress={handleDelete} />
        ) : (
          <Button label="그룹 나가기" variant="danger" onPress={handleLeave} />
        )
      }
    >
      <Stack.Screen
        options={{
          title: isOwner ? '그룹 설정' : '그룹 정보',
          headerRight: isOwner
            ? () => (
                <Pressable
                  onPress={() => void handleSave()}
                  disabled={!dirty || saving}
                  accessibilityRole="button"
                  accessibilityLabel="저장"
                  accessibilityState={{ disabled: !dirty || saving, busy: saving }}
                  hitSlop={12}
                >
                  <Text
                    className={`text-sm font-semibold ${
                      dirty && !saving ? 'text-brand-600' : 'text-ink-subtle'
                    }`}
                  >
                    {saving ? '저장 중…' : '저장'}
                  </Text>
                </Pressable>
              )
            : undefined,
        }}
      />

      <ScrollView contentContainerClassName="gap-6 pb-6" showsVerticalScrollIndicator={false}>
        {/*
          맨 위. 이 화면에서 실제로 자주 하는 일은 초대다 — 이름·설명은 한 번 정하면 잘 안 고친다.
          방장·멤버 둘 다 본다. 초대는 방장만 하는 일이 아니고, 코드 재발급만 방장 몫이다.
        */}
        {group ? (
          <Card>
            <View className="gap-3">
              <View className="flex-row items-center justify-between">
                <Text className="text-sm font-semibold text-ink-muted">초대코드</Text>
                {isOwner ? (
                  <Pressable
                    onPress={handleRotate}
                    disabled={rotating}
                    accessibilityRole="button"
                    accessibilityLabel="초대코드 새로 만들기"
                    accessibilityState={{ disabled: rotating, busy: rotating }}
                    // 12px 글자라 hitSlop 8 로는 32px 뿐이다. 44 를 채운다.
                    hitSlop={14}
                  >
                    <Text className="text-xs font-semibold text-brand-600">
                      {rotating ? '만드는 중…' : '새로 만들기'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              <Text className="text-3xl font-bold tracking-[6px] text-ink">
                {group.invite_code}
              </Text>

              <Button
                label="초대 링크 공유하기"
                variant="secondary"
                onPress={() => void handleShare()}
                icon={<Ionicons name="share-outline" size={16} color="#B9351A" />}
              />
            </View>
          </Card>
        ) : null}

        {isOwner ? (
          <View className="gap-4">
            <View className="gap-1.5">
              <View className="flex-row items-center justify-between">
                <Text className="text-sm font-semibold text-ink">그룹 이름</Text>
                <Text className="text-xs text-ink-subtle">{name.length} / 30</Text>
              </View>
              <Field
                value={name}
                onChangeText={setName}
                maxLength={30}
                placeholder="예) 금요일 모임"
                error={error}
                // 라벨을 카운터와 한 줄에 두느라 Field 밖에 그려서 연결이 끊겼다.
                accessibilityLabel="그룹 이름"
              />
            </View>

            <Field
              label="설명"
              value={description}
              onChangeText={setDescription}
              maxLength={200}
              placeholder="어떤 모임인지 한 줄로"
              multiline
              style={{ height: 76, textAlignVertical: 'top' }}
            />
          </View>
        ) : (
          <Card>
            <View className="gap-1.5">
              <Text className="text-lg font-bold text-ink">{group?.name ?? ''}</Text>
              {group?.description ? (
                <Text className="text-sm text-ink-muted">{group.description}</Text>
              ) : null}
            </View>
          </Card>
        )}

        <View className="gap-2.5">
          <Text className="text-sm font-semibold text-ink" accessibilityRole="header">멤버 {list.length}명</Text>

          <View className="overflow-hidden rounded-2xl border border-surface-border bg-surface">
            {list.map((member, index) => (
              <MemberRow
                key={member.user_id}
                member={member}
                isMe={member.user_id === myId}
                showActions={isOwner && member.user_id !== myId}
                last={index === list.length - 1}
                onTransfer={() => handleTransfer(member)}
                onKick={() => handleKick(member)}
              />
            ))}
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}

function MemberRow({
  member,
  isMe,
  showActions,
  last,
  onTransfer,
  onKick,
}: {
  member: MemberWithProfile;
  isMe: boolean;
  showActions: boolean;
  last: boolean;
  onTransfer: () => void;
  onKick: () => void;
}) {
  const isOwner = member.role === 'owner';

  // 방장 표시와 "나" 표시를 한 칸에 몰아넣는다 (와이어프레임 "방장 · 나")
  const badge = isOwner ? (isMe ? '방장 · 나' : '방장') : isMe ? '나' : null;

  return (
    <View
      className={`flex-row items-center gap-3 px-4 py-3.5 ${
        last ? '' : 'border-b border-surface-border'
      }`}
    >
      <Avatar nickname={member.profile?.nickname} uri={member.profile?.avatar_url} />

      <Text className="flex-1 text-[15px] font-semibold text-ink" numberOfLines={1}>
        {member.profile?.nickname ?? '친구'}
      </Text>

      {badge ? <Badge label={badge} tone={isOwner ? 'brand' : 'neutral'} /> : null}

      {showActions ? (
        <View className="flex-row gap-2">
          <RowButton label="방장 넘기기" onPress={onTransfer} />
          <RowButton label="내보내기" onPress={onKick} danger />
        </View>
      ) : null}
    </View>
  );
}

/** 멤버 행 안에 들어가는 작은 버튼. 공통 Button 은 h-11 이라 행이 너무 두꺼워진다. */
function RowButton({
  label,
  onPress,
  danger = false,
}: {
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      // 32px 버튼이라 최소 터치 영역(44)에 6px씩 모자란다.
      hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
      className={`h-8 justify-center rounded-[10px] border px-3 ${
        danger
          ? 'border-brand-200 active:bg-brand-50'
          : 'border-surface-border active:bg-surface-sunken'
      }`}
    >
      <Text className={`text-[13px] ${danger ? 'text-brand-600' : 'text-ink-muted'}`}>{label}</Text>
    </Pressable>
  );
}
