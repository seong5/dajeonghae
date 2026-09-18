import { create } from 'zustand';

import { activeFixtures } from '@/lib/fixtures';
import { GROUP_IMAGE_BUCKET, removeUploadedImage, uploadPublicImage } from '@/lib/imageUpload';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/authStore';
import type { Group, GroupRole, Profile } from '@/types/database';

export interface GroupSummary extends Group {
  /** 내가 이 그룹에서 방장인지 */
  role: GroupRole;
  /**
   * 이 그룹의 인원.
   *
   * null 은 "0명" 이 아니라 "못 셌다" 다 — 집계만 실패해도 그룹 목록 자체는 살려 두고,
   * 화면은 이때 인원 표시를 아예 그리지 않는다.
   */
  memberCount: number | null;
  /**
   * 홈의 그룹 타일에 겹쳐 세울 얼굴들. 가입이 늦은 순(joined_at desc)이 아니라
   * **먼저 들어온 순**이라 방장이 앞에 선다.
   *
   * memberCount 와 같은 규칙으로 null 은 "못 읽었다" 다. 타일은 그때 얼굴 줄을 안 그린다.
   */
  faces: MemberFace[] | null;
}

/** 그룹 타일이 쓰는 최소한의 얼굴 정보. AvatarStack 의 StackFace 와 모양이 같다. */
export interface MemberFace {
  user_id: string;
  profile: Pick<Profile, 'nickname' | 'avatar_url'> | null;
}

/** 내가 **만든** 그룹이 몇 개인지. `my_group_quota` RPC 가 서버에서 센다. */
export interface GroupQuota {
  used: number;
  allowed: number;
}

/**
 * 그룹 개수 상한에 걸렸다.
 *
 * 이름이 잘못된 게 아니라서 화면이 다르게 보여 준다 — 이름 입력칸 아래
 * 빨간 글씨로 붙이면 사용자가 이름을 고치려 든다.
 * (planStore 의 optionInsertError 와 같은, 에러 코드로 갈라 주는 패턴)
 */
export class GroupQuotaError extends Error {}

export interface MemberWithProfile {
  user_id: string;
  role: GroupRole;
  joined_at: string;
  profile: Pick<Profile, 'id' | 'nickname' | 'avatar_url'> | null;
}

interface GroupState {
  groups: GroupSummary[];
  loading: boolean;
  membersByGroup: Record<string, MemberWithProfile[]>;

  /**
   * 내가 만든 그룹 개수. null 은 "0개" 가 아니라 "못 셌다" 다 —
   * memberCount 와 같은 규칙이고, 화면은 이때 개수 줄을 아예 그리지 않는다.
   */
  quota: GroupQuota | null;

  fetchGroups: () => Promise<void>;
  fetchQuota: () => Promise<void>;
  createGroup: (name: string, description?: string) => Promise<Group>;
  joinByCode: (code: string) => Promise<Group>;
  fetchMembers: (groupId: string) => Promise<void>;
  rotateInviteCode: (groupId: string) => Promise<string>;
  leaveGroup: (groupId: string) => Promise<void>;

  /** 방장만. 이름·설명 수정 */
  updateGroup: (
    groupId: string,
    patch: { name?: string; description?: string | null },
  ) => Promise<void>;
  /** 방장만. 대표 이미지 올리기·바꾸기 (base64 한 장) */
  updateGroupImage: (groupId: string, base64: string) => Promise<void>;
  /** 방장만. 대표 이미지 지우기 */
  removeGroupImage: (groupId: string) => Promise<void>;
  /** 방장만. 멤버 내보내기 */
  kickMember: (groupId: string, userId: string) => Promise<void>;
  /** 방장만. 승격+강등을 한 트랜잭션으로 (transfer_group_ownership RPC) */
  transferOwnership: (groupId: string, toUserId: string) => Promise<void>;
  /** 방장만. 그룹 삭제 */
  deleteGroup: (groupId: string) => Promise<void>;

  getGroup: (groupId: string) => GroupSummary | undefined;
}

export const useGroupStore = create<GroupState>((set, get) => ({
  groups: [],
  loading: false,
  membersByGroup: {},
  quota: null,

  fetchGroups: async () => {
    const fixtures = activeFixtures();
    if (fixtures) {
      set({ groups: fixtures.groups, membersByGroup: fixtures.membersByGroup, loading: false });
      return;
    }

    set({ loading: true });
    try {
      // getUser() 는 /auth/v1/user 왕복이고, 실패해도 error 를 버려서 "그룹이 없다" 와
      // 구별되지 않는다. 세션은 authStore 가 이미 들고 있다.
      // (신원은 RLS 가 서버에서 다시 판정하므로 이 id 는 필터 용도일 뿐이다.)
      const userId = useAuthStore.getState().session?.user.id;
      if (!userId) {
        set({ groups: [] });
        return;
      }

      // 내 멤버십을 훑으면서 그룹을 딸려 온다.
      // user_id 로 꼭 걸러야 한다 — RLS 는 "같은 그룹의 모든 멤버 행" 을 보여 주므로
      // 그냥 읽으면 멤버 수만큼 같은 그룹이 중복해서 나온다.
      //
      // 멤버를 집계(count)가 아니라 행으로 받는다. 홈의 그룹 타일이 얼굴을 겹쳐 세우는데,
      // 집계로는 누가 있는지 알 수 없어서다. 인원 수는 그 행을 세어 얻으므로 임베드는
      // 하나로 족하다 — 그룹 3개 · 그룹당 10명이 상한이라 최대 30행이고, 왕복은 그대로 1번이다.
      // 같은 그룹 멤버의 프로필은 RLS 가 허용한다 (profiles: shares_group_with).
      // 문자열을 쪼개 이어붙이면 결과 타입이 any 가 되므로 한 줄 리터럴로 둔다.
      const { data, error } = await supabase
        .from('group_members')
        .select('role, groups(*, members:group_members(user_id, joined_at, profile:profiles(nickname, avatar_url)))')
        .eq('user_id', userId)
        .order('joined_at', { ascending: false });

      if (error) {
        // 원문을 안 남기면 콘솔에 한국어 한 줄만 남고 원인 흔적이 사라진다.
        // hint 는 권한 계열(42501)에서 고칠 SQL 을 그대로 알려 준다.
        console.warn('그룹을 불러오지 못했어요', error.code, error.message, error.hint);
        throw new Error('그룹을 불러오지 못했어요');
      }

      const groups = (data ?? [])
        .filter((row) => row.groups !== null)
        .map((row) => {
          const { members, ...group } = row.groups;

          // 형태가 어긋나면 "0명" 이 아니라 "못 읽었다"(null) 로 둔다. 화면이 둘을 구별한다.
          if (!Array.isArray(members)) {
            return { ...group, role: row.role, memberCount: null, faces: null };
          }

          // 먼저 들어온 순으로 세운다 — 방장이 맨 앞에 서고, 새로 들어온 사람이 끼어들어
          // 얼굴 순서가 매번 바뀌는 일이 없다.
          const faces = [...members]
            .sort((a, b) => a.joined_at.localeCompare(b.joined_at))
            .map(({ user_id, profile }) => ({ user_id, profile }));

          return { ...group, role: row.role, memberCount: members.length, faces };
        });

      set({ groups });
    } finally {
      set({ loading: false });
    }
  },

  createGroup: async (name, description) => {
    const trimmed = name.trim();
    if (!trimmed) throw new Error('그룹 이름을 입력해 주세요');
    if (trimmed.length > 30) throw new Error('그룹 이름은 30자까지 쓸 수 있어요');

    const { data, error } = await supabase.rpc('create_group', {
      p_name: trimmed,
      p_description: description?.trim() || null,
    });

    if (error) {
      // create_group 이 던지는 다른 예외는 42501(로그인 필요) 하나뿐이라,
      // 이 RPC 에서 P0001 은 곧 개수 초과다. 문구는 DB 가 이미 한국어로 말해 준다.
      if (error.code === 'P0001') throw new GroupQuotaError(error.message);
      throw new Error(error.message || '그룹을 만들지 못했어요');
    }
    if (!data) throw new Error('그룹을 만들지 못했어요');

    await get().fetchGroups();
    // 개수는 곁가지다. 못 읽어도 그룹은 이미 만들어졌으므로 기다리지 않는다.
    void get().fetchQuota();
    return data;
  },

  fetchQuota: async () => {
    const fixtures = activeFixtures();
    if (fixtures) {
      set({ quota: fixtures.quota });
      return;
    }

    // 앱이 직접 셀 수 없다 — fetchGroups 는 group_members 를 타고 오므로
    // **내가 만들고 나간 그룹이 빠진다.** 서버가 세야 숫자가 맞는다.
    const { data, error } = await supabase.rpc('my_group_quota');
    if (error) {
      // 개수를 못 읽는다고 그룹 만들기를 막을 이유는 없다. 안내 한 줄이 빠질 뿐이다.
      console.warn('만든 그룹 수를 읽지 못했어요', error.code, error.message);
      return;
    }

    // returns table 이라 한 줄짜리 배열로 온다.
    set({ quota: data?.[0] ?? null });
  },

  joinByCode: async (code) => {
    const normalized = code.trim().toUpperCase();
    if (normalized.length !== 6) throw new Error('초대코드는 6자리예요');

    const { data, error } = await supabase.rpc('join_group_by_code', { p_code: normalized });

    // DB 함수가 이미 한국어로 말해 준다 (시도 횟수 초과 등)
    if (error) throw new Error(error.message || '참여하지 못했어요');

    // 없는 코드는 예외가 아니라 null 로 온다. DB 가 raise 를 하면 그 호출이 통째로
    // 롤백되면서 시도 횟수 카운터까지 되돌아가 브루트포스 제한이 무력해진다
    // (20260828061341_join_code_limit_no_raise.sql).
    if (!data) throw new Error('존재하지 않는 초대코드예요');

    await get().fetchGroups();
    return data;
  },

  fetchMembers: async (groupId) => {
    const fixtures = activeFixtures();
    if (fixtures) {
      set((state) => ({
        membersByGroup: {
          ...state.membersByGroup,
          [groupId]: fixtures.membersByGroup[groupId] ?? [],
        },
      }));
      return;
    }

    const { data, error } = await supabase
      .from('group_members')
      .select('user_id, role, joined_at, profiles(id, nickname, avatar_url)')
      .eq('group_id', groupId)
      .order('joined_at', { ascending: true });

    if (error) throw new Error('멤버를 불러오지 못했어요');

    const members: MemberWithProfile[] = (data ?? []).map((row) => ({
      user_id: row.user_id,
      role: row.role,
      joined_at: row.joined_at,
      profile: row.profiles,
    }));

    set((state) => ({ membersByGroup: { ...state.membersByGroup, [groupId]: members } }));
  },

  rotateInviteCode: async (groupId) => {
    const { data, error } = await supabase.rpc('rotate_invite_code', { p_group_id: groupId });

    if (error) throw new Error(error.message || '초대코드를 새로 만들지 못했어요');
    if (!data) throw new Error('초대코드를 새로 만들지 못했어요');

    set((state) => ({
      groups: state.groups.map((group) =>
        group.id === groupId ? { ...group, invite_code: data } : group,
      ),
    }));

    return data;
  },

  leaveGroup: async (groupId) => {
    const { data: auth } = await supabase.auth.getUser();
    const userId = auth.user?.id;
    if (!userId) throw new Error('로그인이 필요해요');

    const { error } = await supabase
      .from('group_members')
      .delete()
      .eq('group_id', groupId)
      .eq('user_id', userId);

    if (error) throw new Error('그룹에서 나가지 못했어요');

    set((state) => ({ groups: state.groups.filter((group) => group.id !== groupId) }));
  },

  updateGroup: async (groupId, patch) => {
    const name = patch.name?.trim();
    if (name !== undefined && !name) throw new Error('그룹 이름을 적어 주세요');
    if (name !== undefined && name.length > 30) throw new Error('그룹 이름은 30자까지 쓸 수 있어요');

    const description = patch.description?.trim();
    if (description && description.length > 200) {
      throw new Error('설명은 200자까지 쓸 수 있어요');
    }

    const { data, error } = await supabase
      .from('groups')
      .update({
        ...(name !== undefined ? { name } : {}),
        ...(patch.description !== undefined ? { description: description || null } : {}),
      })
      .eq('id', groupId)
      .select()
      .single();

    // P0002 는 금칙어 트리거다. 여기서 갈라 두지 않으면 욕설을 썼는데
    // "방장만 바꿀 수 있어요" 라는 엉뚱한 안내가 뜬다.
    if (error?.code === 'P0002') throw new Error(error.message);
    // RLS 가 막으면 0행이 돌아오고 single() 이 에러를 낸다 — 방장이 아닌 경우다.
    if (error) throw new Error('그룹 정보를 바꾸지 못했어요. 방장만 바꿀 수 있어요.');

    set((state) => ({
      groups: state.groups.map((group) =>
        group.id === groupId ? { ...group, ...data } : group,
      ),
    }));
  },

  // ── 대표 이미지 ──────────────────────────────────────────
  //
  // authStore 의 프로필 사진과 같은 골격입니다: 올리고 → 행을 갱신하고 → 옛 파일을
  // 지운다. 순서가 중요합니다 — 행 갱신이 실패하면 방금 올린 파일은 아무도 가리키지
  // 않는 쓰레기이고, 옛 파일을 먼저 지우면 갱신에 실패했을 때 사진이 사라집니다.

  updateGroupImage: async (groupId, base64) => {
    const previous = get().getGroup(groupId)?.image_url ?? null;

    // 경로 첫 칸이 group_id 여야 Storage 정책(방장인가)을 통과합니다.
    const publicUrl = await uploadPublicImage(GROUP_IMAGE_BUCKET, groupId, base64);

    const { data, error } = await supabase
      .from('groups')
      .update({ image_url: publicUrl })
      .eq('id', groupId)
      .select()
      .single();

    if (error) {
      await removeUploadedImage(GROUP_IMAGE_BUCKET, publicUrl).catch(() => undefined);
      throw new Error('사진을 저장하지 못했어요. 방장만 바꿀 수 있어요.');
    }

    set((state) => ({
      groups: state.groups.map((group) =>
        group.id === groupId ? { ...group, ...data } : group,
      ),
    }));

    // 옛 파일은 이제 아무도 안 씁니다. 안 지우면 바꿀 때마다 쌓이고, 공개 버킷이라
    // 옛 URL 도 계속 열려 있습니다. 실패해도 알리지 않습니다 — 사진은 이미 바뀌었습니다.
    await removeUploadedImage(GROUP_IMAGE_BUCKET, previous).catch((caught) => {
      console.warn('옛 그룹 사진을 지우지 못했어요', caught);
    });
  },

  removeGroupImage: async (groupId) => {
    const previous = get().getGroup(groupId)?.image_url ?? null;

    const { data, error } = await supabase
      .from('groups')
      .update({ image_url: null })
      .eq('id', groupId)
      .select()
      .single();

    if (error) throw new Error('사진을 지우지 못했어요. 방장만 지울 수 있어요.');

    set((state) => ({
      groups: state.groups.map((group) =>
        group.id === groupId ? { ...group, ...data } : group,
      ),
    }));

    await removeUploadedImage(GROUP_IMAGE_BUCKET, previous).catch((caught) => {
      console.warn('그룹 사진 파일을 지우지 못했어요', caught);
    });
  },

  kickMember: async (groupId, userId) => {
    const { error } = await supabase
      .from('group_members')
      .delete()
      .eq('group_id', groupId)
      .eq('user_id', userId);

    if (error) throw new Error('내보내지 못했어요');

    set((state) => ({
      membersByGroup: {
        ...state.membersByGroup,
        [groupId]: (state.membersByGroup[groupId] ?? []).filter(
          (member) => member.user_id !== userId,
        ),
      },
    }));

    // 초대코드는 **모든 멤버가 볼 수 있다** (groups SELECT 정책이 행 전체를 연다).
    // 그래서 코드를 그대로 두면 내보낸 사람이 그 코드로 곧장 다시 들어온다 —
    // 내보내기가 사실상 무효가 된다. 여기서 자동으로 새로 만든다.
    //
    // 실패해도 throw 하지 않는다. 내보내기는 이미 끝났고, 되돌릴 수도 없다.
    // 방장은 설정 화면에서 직접 다시 만들 수 있다.
    try {
      await get().rotateInviteCode(groupId);
    } catch (caught) {
      console.warn('내보낸 뒤 초대코드를 새로 만들지 못했어요', caught);
    }
  },

  transferOwnership: async (groupId, toUserId) => {
    // 함수가 한국어로 거절 사유를 말해 준다 ('방장만 넘길 수 있어요' 등)
    const { error } = await supabase.rpc('transfer_group_ownership', {
      p_group_id: groupId,
      p_to_user_id: toUserId,
    });

    if (error) throw new Error(error.message || '방장을 넘기지 못했어요');

    const { data: auth } = await supabase.auth.getUser();
    const myId = auth.user?.id;

    // 내 역할이 바뀌었으므로 그룹 목록의 role 도 같이 내린다.
    set((state) => ({
      groups: state.groups.map((group) =>
        group.id === groupId ? { ...group, role: 'member' as GroupRole } : group,
      ),
      membersByGroup: {
        ...state.membersByGroup,
        [groupId]: (state.membersByGroup[groupId] ?? []).map((member) => {
          if (member.user_id === toUserId) return { ...member, role: 'owner' as GroupRole };
          if (member.user_id === myId) return { ...member, role: 'member' as GroupRole };
          return member;
        }),
      },
    }));
  },

  deleteGroup: async (groupId) => {
    // 대표 이미지는 **삭제보다 먼저** 지웁니다. 그룹 행이 사라지면 Storage 정책
    // (그 그룹의 방장인가)이 더 이상 참일 수 없어 파일을 영영 못 지웁니다.
    // 공개 버킷이라 남은 파일의 URL 은 계속 열려 있습니다.
    // 실패해도 삭제는 계속합니다 — 사진 한 장 때문에 막을 수는 없습니다.
    const image = get().getGroup(groupId)?.image_url ?? null;
    await removeUploadedImage(GROUP_IMAGE_BUCKET, image).catch((caught) => {
      console.warn('그룹 사진을 지우지 못했어요', caught);
    });

    const { error } = await supabase.from('groups').delete().eq('id', groupId);
    if (error) throw new Error('그룹을 지우지 못했어요. 방장만 지울 수 있어요.');

    set((state) => ({
      groups: state.groups.filter((group) => group.id !== groupId),
    }));

    // 지운 만큼 만들 수 있는 개수가 돌아온다.
    void get().fetchQuota();
  },

  getGroup: (groupId) => get().groups.find((group) => group.id === groupId),
}));
