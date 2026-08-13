import { create } from 'zustand';

import { activeFixtures } from '@/lib/fixtures';
import { supabase } from '@/lib/supabase';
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
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth.user?.id;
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

      if (error) throw new Error('그룹을 불러오지 못했어요');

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

  getGroup: (groupId) => get().groups.find((group) => group.id === groupId),
}));
