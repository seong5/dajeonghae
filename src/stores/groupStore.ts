import { create } from 'zustand';

import { activeFixtures } from '@/lib/fixtures';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/authStore';
import type { Group, GroupRole, Profile } from '@/types/database';

export interface GroupSummary extends Group {
  /** 내가 이 그룹에서 방장인지 */
  role: GroupRole;
}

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

  fetchGroups: () => Promise<void>;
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
      const { data, error } = await supabase
        .from('group_members')
        .select('role, groups(*)')
        .eq('user_id', userId)
        .order('joined_at', { ascending: false });

      if (error) {
        // 원문을 안 남기면 콘솔에 한국어 한 줄만 남고 원인 흔적이 사라진다.
        // hint 는 권한 계열(42501)에서 고칠 SQL 을 그대로 알려 준다.
        console.warn('그룹을 불러오지 못했어요', error.code, error.message, error.hint);
        throw new Error('그룹을 불러오지 못했어요');
      }

      const groups = (data ?? [])
        .filter((row): row is typeof row & { groups: Group } => row.groups !== null)
        .map((row) => ({ ...row.groups, role: row.role }));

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

    if (error) throw new Error(error.message || '그룹을 만들지 못했어요');
    if (!data) throw new Error('그룹을 만들지 못했어요');

    await get().fetchGroups();
    return data;
  },

  joinByCode: async (code) => {
    const normalized = code.trim().toUpperCase();
    if (normalized.length !== 6) throw new Error('초대코드는 6자리예요');

    const { data, error } = await supabase.rpc('join_group_by_code', { p_code: normalized });

    // DB 함수가 이미 한국어로 말해 준다 ('존재하지 않는 초대코드예요' 등)
    if (error) throw new Error(error.message || '참여하지 못했어요');
    if (!data) throw new Error('참여하지 못했어요');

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

    // RLS 가 막으면 0행이 돌아오고 single() 이 에러를 낸다 — 방장이 아닌 경우다.
    if (error) throw new Error('그룹 정보를 바꾸지 못했어요. 방장만 바꿀 수 있어요.');

    set((state) => ({
      groups: state.groups.map((group) =>
        group.id === groupId ? { ...group, ...data } : group,
      ),
    }));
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
    const { error } = await supabase.from('groups').delete().eq('id', groupId);
    if (error) throw new Error('그룹을 지우지 못했어요. 방장만 지울 수 있어요.');

    set((state) => ({
      groups: state.groups.filter((group) => group.id !== groupId),
    }));
  },

  getGroup: (groupId) => get().groups.find((group) => group.id === groupId),
}));
