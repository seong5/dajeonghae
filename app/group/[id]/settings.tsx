import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Share, Text, View } from 'react-native';

import { CopyPill } from '@/components/CopyPill';
import { GroupAvatar } from '@/components/GroupAvatar';
import { ActionSheet, Avatar, Badge, Button, Field, type ActionSheetItem } from '@/components/ui';
import { GroupInfoHeader, splitPlans } from '@/features/group';
import { ReportSheet, displayNickname, type ReportTarget } from '@/features/moderation';
import { usePickImage } from '@/hooks/usePickImage';
import { fixtureMode } from '@/lib/fixtures';
import { useAuthStore } from '@/stores/authStore';
import { useGroupStore, type MemberWithProfile } from '@/stores/groupStore';
import { useModerationStore } from '@/stores/moderationStore';
import { usePlanStore } from '@/stores/planStore';

// ============================================================
// 그룹 정보 (방장에게는 설정).
//
// 와이어프레임 15a·15b 는 사실상 같은 화면의 권한 2변주라 한 파일에 둔다.
// 나누면 멤버 리스트 마크업이 통째로 복제된다.
//
// 이름·설명 고치기는 「편집」 뒤로 접었다 — 한 번 정하면 거의 안 고치는데 늘 펼쳐 두면
// 정작 이 화면에서 자주 하는 일(초대·멤버 확인)이 아래로 밀린다.
//
// 파괴적 동작 3종(내보내기·방장 넘기기·삭제/나가기)은 전부 확인을 거친다.
// ============================================================

export default function GroupSettingsScreen() {
  const router = useRouter();
  const { id: groupId } = useLocalSearchParams<{ id: string }>();

  const myId = useAuthStore((state) => state.session?.user.id);

  const blockUser = useModerationStore((state) => state.blockUser);
  const isBlocked = useModerationStore((state) => state.isBlocked);
  // 차단 목록이 바뀌면 멤버 줄의 이름도 다시 그려져야 한다.
  useModerationStore((state) => state.blocked);
  const [reporting, setReporting] = useState<ReportTarget | null>(null);
  const group = useGroupStore((state) => state.getGroup(groupId));
  const members = useGroupStore((state) => state.membersByGroup[groupId]);
  const fetchMembers = useGroupStore((state) => state.fetchMembers);
  const updateGroup = useGroupStore((state) => state.updateGroup);
  const updateGroupImage = useGroupStore((state) => state.updateGroupImage);
  const removeGroupImage = useGroupStore((state) => state.removeGroupImage);
  const kickMember = useGroupStore((state) => state.kickMember);
  const transferOwnership = useGroupStore((state) => state.transferOwnership);
  const deleteGroup = useGroupStore((state) => state.deleteGroup);
  const leaveGroup = useGroupStore((state) => state.leaveGroup);
  const rotateInviteCode = useGroupStore((state) => state.rotateInviteCode);

  const plans = usePlanStore((state) => state.plansByGroup[groupId]);
  const fetchPlans = usePlanStore((state) => state.fetchPlans);

  const isOwner = group?.role === 'owner';

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(group?.name ?? '');
  const [description, setDescription] = useState(group?.description ?? '');
  const [saving, setSaving] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [managing, setManaging] = useState<MemberWithProfile | null>(null);
  const [imageBusy, setImageBusy] = useState(false);

  const pickImage = usePickImage();

  useFocusEffect(
    useCallback(() => {
      void fetchMembers(groupId).catch(() => undefined);
      // 활동 요약을 세려면 정하기 목록이 있어야 한다. 그룹 홈에서 넘어왔으면 이미 읽혀 있다.
      void fetchPlans(groupId).catch(() => undefined);
    }, [groupId, fetchMembers, fetchPlans]),
  );

  const list = useMemo(() => members ?? [], [members]);
  const counts = useMemo(() => splitPlans(plans ?? []), [plans]);

  const dirty = group ? name !== group.name || description !== (group.description ?? '') : false;

  const handleToggleEdit = async () => {
    if (!editing) {
      // 들어갈 때마다 지금 값에서 시작한다. 저장을 안 하고 나갔던 편집이 남아 있으면 안 된다.
      setName(group?.name ?? '');
      setDescription(group?.description ?? '');
      setError(null);
      setEditing(true);
      return;
    }

    if (!dirty) {
      setEditing(false);
      return;
    }

    // 이름을 지우고 완료를 누르면 빈 문자열로 저장하러 갔다. 만들 때는 막는데
    // (create-group · new-plan · edit 전부 trim 검사) 고칠 때만 뚫려 있었다.
    // 편집 모드에 남긴다 — 나가 버리면 무엇이 잘못됐는지 볼 자리가 없다.
    if (!name.trim()) {
      setError('그룹 이름은 비워 둘 수 없어요');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await updateGroup(groupId, { name, description });
      setEditing(false);
    } catch (caught) {
      // 편집 모드에 남긴다 — 고치던 글을 잃지 않게.
      setError(caught instanceof Error ? caught.message : '바꾸지 못했어요');
    } finally {
      setSaving(false);
    }
  };

  // ── 대표 이미지 ──────────────────────────────────────────
  //
  // 편집 카드 안에 두므로 방장만 닿는다 — 「편집」 버튼 자체가 방장에게만 뜨고
  // (GroupInfoHeader 의 isOwner), groups UPDATE 는 RLS 가 다시 방장으로 막는다.
  // 멤버는 그룹 홈 머리에서 사진을 보기만 한다.
  const pickGroupImage = () => {
    if (fixtureMode.enabled) {
      // 목업은 읽기 전용인데 이 동작은 실제로 파일을 올린다.
      Alert.alert('목업 모드예요', '사진 바꾸기는 목업을 끈 뒤에 해 주세요.');
      return;
    }

    const actions: Parameters<typeof Alert.alert>[2] = [
      { text: '앨범에서 고르기', onPress: () => void runPickGroupImage('library') },
      { text: '카메라로 찍기', onPress: () => void runPickGroupImage('camera') },
    ];

    if (group?.image_url) {
      actions.push({
        text: '사진 지우기',
        style: 'destructive',
        onPress: () => void runRemoveGroupImage(),
      });
    }
    actions.push({ text: '취소', style: 'cancel' });

    Alert.alert('모임 사진', '이 그룹의 멤버들에게 이 사진이 보여요.', actions);
  };

  const runPickGroupImage = async (from: 'library' | 'camera') => {
    if (imageBusy) return;

    const picked = await pickImage(from);
    if (!picked) return;

    setImageBusy(true);
    try {
      await updateGroupImage(groupId, picked.base64);
    } catch (caught) {
      Alert.alert('앗', caught instanceof Error ? caught.message : '사진을 바꾸지 못했어요');
    } finally {
      setImageBusy(false);
    }
  };

  const runRemoveGroupImage = async () => {
    if (imageBusy) return;
    setImageBusy(true);
    try {
      await removeGroupImage(groupId);
    } catch (caught) {
      Alert.alert('앗', caught instanceof Error ? caught.message : '사진을 지우지 못했어요');
    } finally {
      setImageBusy(false);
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

  const handleDelete = () => {
    Alert.alert('그룹을 삭제할까요?', '정하기·후보·일정이 전부 사라지고 되돌릴 수 없어요.', [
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
    ]);
  };

  const handleLeave = () => {
    Alert.alert(
      '그룹에서 나갈까요?',
      '다시 들어오려면 초대코드가 필요해요.\n아직 정해지지 않은 정하기에 눌러 둔 표도 함께 빠져요.',
      [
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
      ],
    );
  };

  // 확인 문구는 시트 안에서 끝난다 (ActionSheetItem.confirm) — 시트에서 시스템 Alert 로
  // 넘어가면 생김새가 튀고 화면이 두 번 바뀐다.
  const memberActions: ActionSheetItem[] = useMemo(() => {
    if (!managing) return [];
    const nickname = managing.profile?.nickname ?? '이 멤버';

    // 내가 만든 그룹이면 한 줄 더 붙인다. 넘기고 나면 삭제 권한이 없어져
    // (그룹 삭제는 role 기준) 이 그룹은 내가 만든 개수에서 영영 안 빠진다.
    // 되돌릴 수 없는 행동 직전이 이걸 알릴 유일한 자리다.
    const createdByMe = !!group?.created_by && group.created_by === myId;

    // 신고 · 차단은 멤버 누구나 쓸 수 있다. 방장 전용인 아래 둘보다 앞에 둔다 —
    // 목록의 대부분을 차지하는 일반 멤버에게는 이 둘이 전부다.
    //
    // description 이 네 동작의 **결과**를 갈라 준다. 라벨만으로는 「차단」과
    // 「내보내기」가 구별되지 않는다 (차단은 내 시야, 내보내기는 그룹의 구성).
    const blocked = isBlocked(managing.user_id);

    const common: ActionSheetItem[] = [
      {
        label: '신고하기',
        icon: 'flag-outline',
        description: '운영자가 24시간 안에 확인해요. 상대는 알 수 없어요.',
        onPress: () => setReporting({ type: 'user', id: managing.user_id }),
      },
      blocked
        ? {
            label: '차단한 분이에요',
            icon: 'eye-off-outline',
            description: '차단은 「마이 → 차단한 사용자」에서 풀 수 있어요.',
            onPress: () => router.push('/blocked'),
          }
        : {
            label: '차단하기',
            icon: 'eye-off-outline',
            description: '이 분이 올린 후보와 이름이 나에게만 가려져요. 표는 그대로예요.',
            onPress: async () => {
              try {
                await blockUser({
                  id: managing.user_id,
                  nickname: managing.profile?.nickname ?? null,
                });
              } catch (caught) {
                Alert.alert('앗', caught instanceof Error ? caught.message : '실패했어요');
              }
            },
            confirm: {
              title: `${nickname}님을 차단할까요?`,
              description:
                '이 분이 올린 후보와 이름이 회원님께만 가려져요.\n' +
                '상대는 알 수 없고, 투표 결과는 그대로예요.',
              confirmLabel: '차단하기',
            },
          },
    ];

    if (!isOwner) return common;

    return [
      ...common,
      {
        label: '방장 넘기기',
        icon: 'swap-horizontal-outline',
        onPress: async () => {
          try {
            await transferOwnership(groupId, managing.user_id);
          } catch (caught) {
            Alert.alert('앗', caught instanceof Error ? caught.message : '실패했어요');
          }
        },
        confirm: {
          title: `${nickname}님에게 방장을 넘길까요?`,
          description:
            '넘기고 나면 나는 일반 멤버가 돼요. 되돌리려면 새 방장이 다시 넘겨 줘야 해요.' +
            (createdByMe ? '\n내가 만든 그룹 개수에는 그대로 남아요.' : ''),
          confirmLabel: '넘기기',
        },
      },
      {
        label: '내보내기',
        icon: 'exit-outline',
        description: '이 모임에서 빠져요. 상대에게 보이고, 초대코드도 새로 만들어져요.',
        destructive: true,
        onPress: async () => {
          try {
            await kickMember(groupId, managing.user_id);
          } catch (caught) {
            Alert.alert('앗', caught instanceof Error ? caught.message : '실패했어요');
          }
        },
        confirm: {
          title: `${nickname}님을 내보낼까요?`,
          // 초대코드는 모든 멤버가 볼 수 있어서, 그대로 두면 내보낸 사람이 곧장
          // 다시 들어온다. groupStore.kickMember 가 자동으로 새로 만든다 —
          // 남들이 들고 있던 옛 코드도 함께 무효가 되므로 미리 알린다.
          description:
            '옛 코드로 다시 들어오지 못하도록 초대코드도 새로 만들어요.\n' +
            '아직 정해지지 않은 정하기에서 그분 표도 빠져요.',
          confirmLabel: '내보내기',
        },
      },
    ];
  }, [
    managing,
    groupId,
    transferOwnership,
    kickMember,
    group?.created_by,
    myId,
    isOwner,
    isBlocked,
    blockUser,
    router,
  ]);

  const creator = group?.created_by
    ? list.find((member) => member.user_id === group.created_by)
    : undefined;

  return (
    <View className="flex-1 bg-surface-sunken">
      <GroupInfoHeader
        // 편집 중에는 입력칸을 따라 머리 제목도 같이 바뀐다.
        name={(editing ? name : group?.name) ?? ''}
        description={editing ? null : (group?.description ?? null)}
        memberCount={list.length}
        createdByMe={!!group?.created_by && group.created_by === myId}
        creatorNickname={creator?.profile?.nickname ?? null}
        isOwner={!!isOwner}
        editing={editing}
        saving={saving}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        onToggleEdit={() => void handleToggleEdit()}
      />

      <View className="-mt-3.5 flex-1 overflow-hidden rounded-t-3xl bg-surface-sunken">
        <ScrollView
          contentContainerClassName="gap-[22px] px-5 pb-8 pt-6"
          showsVerticalScrollIndicator={false}
        >
          {editing ? (
            <View className="gap-4 rounded-2xl border border-surface-border bg-surface p-[18px]">
              <Pressable
                onPress={pickGroupImage}
                disabled={imageBusy}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={group?.image_url ? '모임 사진 바꾸기' : '모임 사진 등록하기'}
                className="flex-row items-center gap-3.5"
              >
                <View>
                  <GroupAvatar name={group?.name} uri={group?.image_url} size="lg" />

                  {/* 누를 수 있다는 표식. 사진이 있으면 사진을 가리지 않게 모서리에 둔다. */}
                  <View className="absolute -bottom-0.5 -right-0.5 h-6 w-6 items-center justify-center rounded-full border-2 border-surface bg-brand-500">
                    <Ionicons
                      name={imageBusy ? 'ellipsis-horizontal' : 'camera'}
                      size={12}
                      color="#FFFFFF"
                    />
                  </View>
                </View>

                <Text className="text-[13px] text-ink-muted">
                  {imageBusy ? '사진을 올리는 중…' : '눌러서 모임 사진 바꾸기'}
                </Text>
              </Pressable>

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
          ) : null}

          {/*
            이 화면에서 실제로 자주 하는 일은 초대다. 방장·멤버 둘 다 본다 —
            초대는 방장만 하는 일이 아니고, 코드 재발급만 방장 몫이다.
          */}
          {group ? (
            <View className="gap-3.5 rounded-2xl border border-surface-border bg-surface p-[18px]">
              <View className="flex-row items-center gap-2">
                <Text className="text-[13px] font-semibold text-ink-muted">초대코드</Text>
                <View className="flex-1" />

                <CopyPill
                  value={group.invite_code}
                  label="복사"
                  copiedLabel="복사됐어요"
                  tone="brand"
                />

                {isOwner ? (
                  <Pressable
                    onPress={handleRotate}
                    disabled={rotating}
                    accessibilityRole="button"
                    accessibilityLabel="초대코드 새로 만들기"
                    accessibilityState={{ disabled: rotating, busy: rotating }}
                    // 30px 짜리 배지라 최소 터치 영역(44)에 모자란다.
                    hitSlop={{ top: 7, bottom: 7, left: 8, right: 8 }}
                    className="h-[30px] flex-row items-center gap-1.5 rounded-full border border-surface-border bg-surface-sunken px-3 active:opacity-70"
                  >
                    <Ionicons name="refresh" size={13} color="#6B7280" />
                    <Text className="text-xs font-semibold text-ink-muted">
                      {rotating ? '만드는 중…' : '재발급'}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              {/* 자간이 넓으면 코드가 낱자로 흩어져 읽는 단위가 사라진다. */}
              <Text className="text-[32px] font-extrabold leading-9 tracking-[4.5px] text-ink">
                {group.invite_code}
              </Text>

              <Button
                label="초대 링크 공유하기"
                variant="secondary"
                onPress={() => void handleShare()}
                icon={<Ionicons name="share-outline" size={16} color="#B9351A" />}
              />
            </View>
          ) : null}

          <View className="flex-row gap-2.5">
            <StatTile label="정해진 것" count={counts.resolved.length} tone="accent" />
            <StatTile label="고르는 중" count={counts.open.length} tone="brand" />
            {/*
              취소된 정하기까지 여기 센다. 라벨과 정확히는 안 맞지만, 어디에도 안 세면
              취소는 이 화면에서 아예 없던 일이 된다.
            */}
            <StatTile label="못 정함" count={counts.closed.length} tone="muted" />
          </View>

          <View className="gap-3">
            <Text className="text-sm font-bold text-ink" accessibilityRole="header">
              멤버 {list.length}명
            </Text>

            <View className="overflow-hidden rounded-2xl border border-surface-border bg-surface">
              {list.map((member, index) => (
                <MemberRow
                  key={member.user_id}
                  member={member}
                  isMe={member.user_id === myId}
                  // 나 말고는 누구나 ⋯ 를 쓴다. 방장 전용 항목은 시트 안에서 갈린다 —
                  // 신고 · 차단은 일반 멤버에게도 필요하다 (App Store 지침 1.2).
                  showActions={member.user_id !== myId}
                  blocked={isBlocked(member.user_id)}
                  last={index === list.length - 1}
                  onManage={() => setManaging(member)}
                />
              ))}
            </View>
          </View>

          {/*
            큰 버튼으로 화면 아래 고정돼 있던 것을 평범한 행으로 내렸다 —
            실수로 누를 일이 가장 큰 동작이 가장 누르기 쉬운 자리에 있었다.
          */}
          {/* 모임 이름 · 소개 · 대표 사진은 방장만 쓴다. 신고할 길이 없으면
              불편한 멤버에게 남는 선택지가 「나가기」뿐이다. */}
          <ReportRow onPress={() => setReporting({ type: 'group', id: groupId })} />

          <DangerRow
            label={isOwner ? '그룹 삭제' : '그룹 나가기'}
            onPress={isOwner ? handleDelete : handleLeave}
          />
        </ScrollView>
      </View>

      <ActionSheet
        visible={managing !== null}
        onClose={() => setManaging(null)}
        title={displayNickname(managing?.profile, isBlocked(managing?.user_id))}
        items={memberActions}
      />

      <ReportSheet target={reporting} onClose={() => setReporting(null)} />
    </View>
  );
}

/** 모임 신고 한 줄. 되돌릴 수 없는 동작은 아니라 DangerRow 와 색을 달리 한다. */
function ReportRow({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="flex-row items-center gap-2.5 rounded-2xl border border-surface-border bg-surface px-4 py-4 active:bg-surface-sunken"
    >
      <Ionicons name="flag-outline" size={18} color="#6B7280" />
      <Text className="flex-1 text-[15px] text-ink">이 모임 신고하기</Text>
    </Pressable>
  );
}

/** 활동 요약 한 칸. 그룹이 지금까지 무엇을 했는지 — 이 화면에서 처음 보여 준다. */
function StatTile({
  label,
  count,
  tone,
}: {
  label: string;
  count: number;
  tone: 'accent' | 'brand' | 'muted';
}) {
  const color =
    tone === 'accent' ? 'text-accent-700' : tone === 'brand' ? 'text-brand-500' : 'text-ink-subtle';

  return (
    <View className="flex-1 gap-1 rounded-2xl border border-surface-border bg-surface p-4">
      <Text className={`text-2xl font-extrabold leading-6 ${color}`}>{count}</Text>
      <Text className="text-[13px] text-ink-muted">{label}</Text>
    </View>
  );
}

function MemberRow({
  member,
  isMe,
  showActions,
  blocked,
  last,
  onManage,
}: {
  member: MemberWithProfile;
  isMe: boolean;
  showActions: boolean;
  /** 내가 차단한 사람. 이름과 사진을 가린다 (표시 계층에서만). */
  blocked: boolean;
  last: boolean;
  onManage: () => void;
}) {
  const isOwner = member.role === 'owner';

  // 방장 표시와 "나" 표시를 한 칸에 몰아넣는다 (와이어프레임 "방장 · 나")
  const badge = isOwner ? (isMe ? '방장 · 나' : '방장') : isMe ? '나' : null;

  // 차단하면 사진도 가려야 한다 — Avatar 에 uri 를 넘기지 않으면 이니셜로 떨어진다.
  const name = displayNickname(member.profile, blocked);

  return (
    <View
      className={`flex-row items-center gap-3 px-4 py-3.5 ${
        last ? '' : 'border-b border-surface-border'
      }`}
    >
      <Avatar nickname={name} uri={blocked ? null : member.profile?.avatar_url} />

      <Text
        className={`flex-1 text-[15px] font-semibold ${blocked ? 'text-ink-muted' : 'text-ink'}`}
        numberOfLines={1}
      >
        {name}
      </Text>

      {/* 뱃지와 ⋯ 는 함께 보인다. 이제 방장이 아닌 사람도 ⋯ 를 쓰므로
          (신고 · 차단) 둘 중 하나만 그리면 「방장」 표시가 사라진다. */}
      {badge ? <Badge label={badge} tone={isOwner ? 'brand' : 'neutral'} /> : null}

      {showActions ? (
        <Pressable
          onPress={onManage}
          // 19 + 14×2 = 47. 정하기 상세의 같은 ⋯ 와 값을 맞춘다 — 12 면 43 이라 모자란다.
          hitSlop={14}
          accessibilityRole="button"
          accessibilityLabel={`${name} 관리`}
        >
          <Ionicons name="ellipsis-horizontal" size={19} color="#6B7280" />
        </Pressable>
      ) : null}
    </View>
  );
}

/** 되돌릴 수 없는 동작 한 줄. 누르면 확인을 거친다. */
function DangerRow({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="flex-row items-center gap-2.5 rounded-2xl border border-surface-border bg-surface p-4 active:bg-brand-50"
    >
      <Text className="flex-1 text-[15px] text-brand-600">{label}</Text>
      <Ionicons name="chevron-forward" size={17} color="#FFC7B8" />
    </Pressable>
  );
}
