import { create } from 'zustand';

import { activeFixtures } from '@/lib/fixtures';
import { supabase } from '@/lib/supabase';
import type {
  DecisionPlan,
  PlanKind,
  PlanOption,
  Profile,
  ResolutionRule,
  VoteValue,
} from '@/types/database';

// ============================================================
// 투표(= "정하기") 상태.
//
// 후보/집계/내 표를 따로 읽어 와서 화면용으로 합칩니다.
// 실시간 갱신은 useRealtimePlan 훅이 fetchPlanDetail 을 다시 부르는 방식입니다.
// ============================================================

export interface PlanOptionWithStats extends PlanOption {
  likes: number;
  dislikes: number;
  score: number;
  creator: Pick<Profile, 'nickname' | 'avatar_url'> | null;
  /** 내가 누른 표. 아직 안 눌렀으면 null */
  myVote: VoteValue | null;
}

export interface PlanDetail {
  plan: DecisionPlan;
  options: PlanOptionWithStats[];
}

export interface CreatePlanInput {
  groupId: string;
  title: string;
  kind: PlanKind;
  closesAt: Date;
  resolutionRule?: ResolutionRule;
  /** kind 가 datetime 이 아닐 때, 확정되면 만들 일정의 시작 시각 */
  meetAt?: Date | null;
  durationMinutes?: number;
}

export interface AddOptionInput {
  planId: string;
  title: string;
  memo?: string | null;
  /** 카카오에서 고른 장소 (직접 입력이면 생략) */
  place?: {
    kakao_place_id: string;
    place_name: string;
    address: string | null;
    road_address: string | null;
    category_name: string | null;
    place_url: string | null;
    phone: string | null;
    lat: number | null;
    lng: number | null;
  } | null;
  /** kind 가 datetime 인 투표의 후보 */
  startsAt?: Date | null;
  endsAt?: Date | null;
}

interface PlanState {
  plansByGroup: Record<string, DecisionPlan[]>;
  detailByPlan: Record<string, PlanDetail>;
  loadingPlanIds: string[];

  fetchPlans: (groupId: string) => Promise<void>;
  createPlan: (input: CreatePlanInput) => Promise<DecisionPlan>;
  cancelPlan: (planId: string, groupId: string) => Promise<void>;

  fetchPlanDetail: (planId: string) => Promise<void>;
  addOption: (input: AddOptionInput) => Promise<void>;
  removeOption: (planId: string, optionId: string) => Promise<void>;

  vote: (planId: string, optionId: string, value: VoteValue) => Promise<void>;
  resolveTie: (planId: string, optionId: string) => Promise<void>;
}

export const usePlanStore = create<PlanState>((set, get) => ({
  plansByGroup: {},
  detailByPlan: {},
  loadingPlanIds: [],

  fetchPlans: async (groupId) => {
    const fixtures = activeFixtures();
    if (fixtures) {
      set((state) => ({
        plansByGroup: { ...state.plansByGroup, [groupId]: fixtures.plansByGroup[groupId] ?? [] },
      }));
      return;
    }

    const { data, error } = await supabase
      .from('decision_plans')
      .select('*')
      .eq('group_id', groupId)
      .order('closes_at', { ascending: false });

    if (error) throw new Error('투표를 불러오지 못했어요');

    set((state) => ({ plansByGroup: { ...state.plansByGroup, [groupId]: data ?? [] } }));
  },

  createPlan: async (input) => {
    const { data: auth } = await supabase.auth.getUser();
    const userId = auth.user?.id;
    if (!userId) throw new Error('로그인이 필요해요');

    const title = input.title.trim();
    if (!title) throw new Error('무엇을 정할지 적어 주세요');
    if (title.length > 60) throw new Error('제목은 60자까지 쓸 수 있어요');
    if (input.closesAt.getTime() <= Date.now()) throw new Error('마감 시각은 지금보다 뒤여야 해요');

    const { data, error } = await supabase
      .from('decision_plans')
      .insert({
        group_id: input.groupId,
        title,
        kind: input.kind,
        resolution_rule: input.resolutionRule ?? 'plurality',
        closes_at: input.closesAt.toISOString(),
        meet_at: input.meetAt ? input.meetAt.toISOString() : null,
        duration_minutes: input.durationMinutes ?? 120,
        created_by: userId,
      })
      .select()
      .single();

    if (error) throw new Error('투표를 만들지 못했어요');

    await get().fetchPlans(input.groupId);
    return data;
  },

  cancelPlan: async (planId, groupId) => {
    const { error } = await supabase
      .from('decision_plans')
      .update({ status: 'cancelled' })
      .eq('id', planId);

    if (error) throw new Error('투표를 취소하지 못했어요');
    await get().fetchPlans(groupId);
  },

  fetchPlanDetail: async (planId) => {
    const fixtures = activeFixtures();
    if (fixtures) {
      const detail = fixtures.detailByPlan[planId];
      if (detail) {
        set((state) => ({ detailByPlan: { ...state.detailByPlan, [planId]: detail } }));
      }
      return;
    }

    set((state) => ({
      loadingPlanIds: state.loadingPlanIds.includes(planId)
        ? state.loadingPlanIds
        : [...state.loadingPlanIds, planId],
    }));

    try {
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth.user?.id ?? null;

      const [planResult, optionsResult, countsResult, votesResult] = await Promise.all([
        supabase.from('decision_plans').select('*').eq('id', planId).single(),
        supabase
          .from('options')
          .select('*, creator:profiles(nickname, avatar_url)')
          .eq('plan_id', planId)
          .order('created_at', { ascending: true }),
        supabase.from('option_vote_counts').select('*').eq('plan_id', planId),
        userId
          ? supabase.from('votes').select('option_id, value').eq('plan_id', planId).eq(
            'user_id',
            userId,
          )
          : Promise.resolve({ data: [], error: null } as const),
      ]);

      if (planResult.error) throw new Error('투표를 불러오지 못했어요');
      if (optionsResult.error) throw new Error('후보를 불러오지 못했어요');

      const countsByOption = new Map(
        (countsResult.data ?? []).map((row) => [row.option_id, row]),
      );
      const myVoteByOption = new Map(
        (votesResult.data ?? []).map((row) => [row.option_id, row.value as VoteValue]),
      );

      const options: PlanOptionWithStats[] = (optionsResult.data ?? []).map((row) => {
        const { creator, ...option } = row;
        const counts = countsByOption.get(option.id);
        return {
          ...option,
          likes: counts?.likes ?? 0,
          dislikes: counts?.dislikes ?? 0,
          score: counts?.score ?? 0,
          creator,
          myVote: myVoteByOption.get(option.id) ?? null,
        };
      });

      set((state) => ({
        detailByPlan: {
          ...state.detailByPlan,
          [planId]: { plan: planResult.data, options },
        },
      }));
    } finally {
      set((state) => ({
        loadingPlanIds: state.loadingPlanIds.filter((id) => id !== planId),
      }));
    }
  },

  addOption: async (input) => {
    const { data: auth } = await supabase.auth.getUser();
    const userId = auth.user?.id;
    if (!userId) throw new Error('로그인이 필요해요');

    const title = input.title.trim();
    if (!title) throw new Error('후보 이름을 적어 주세요');
    if (title.length > 60) throw new Error('후보 이름은 60자까지 쓸 수 있어요');

    const { error } = await supabase.from('options').insert({
      plan_id: input.planId,
      title,
      memo: input.memo?.trim() || null,
      created_by: userId,
      starts_at: input.startsAt ? input.startsAt.toISOString() : null,
      ends_at: input.endsAt ? input.endsAt.toISOString() : null,
      ...(input.place ?? {}),
    });

    if (error) {
      // 같은 plan 에 같은 장소를 두 번 올리면 유니크 인덱스에 걸린다.
      if (error.code === '23505') throw new Error('이미 올라온 후보예요');
      // RLS 가 막았다면 대개 마감된 투표다.
      throw new Error('후보를 등록하지 못했어요. 이미 마감된 투표일 수 있어요.');
    }

    await get().fetchPlanDetail(input.planId);
  },

  removeOption: async (planId, optionId) => {
    const { error } = await supabase.from('options').delete().eq('id', optionId);
    if (error) throw new Error('후보를 지우지 못했어요');
    await get().fetchPlanDetail(planId);
  },

  vote: async (planId, optionId, value) => {
    const detail = get().detailByPlan[planId];
    const target = detail?.options.find((option) => option.id === optionId);
    if (!detail || !target) return;

    // 같은 버튼을 다시 누르면 취소. DB 의 cast_vote 는 0 을 "취소" 로 받는다.
    const nextVote: VoteValue | null = target.myVote === value ? null : value;
    const previous = detail.options;

    // 목업 모드에서는 화면만 바꾸고 서버로 보내지 않는다.
    // (목업 후보 id 가 DB 에 없어 실패 → 롤백되면 버튼이 도로 튕겨 보인다)
    if (activeFixtures()) {
      set((state) => ({
        detailByPlan: {
          ...state.detailByPlan,
          [planId]: {
            ...detail,
            options: detail.options.map((option) =>
              option.id === optionId ? applyVote(option, nextVote) : option,
            ),
          },
        },
      }));
      return;
    }

    set((state) => ({
      detailByPlan: {
        ...state.detailByPlan,
        [planId]: {
          ...detail,
          options: detail.options.map((option) =>
            option.id === optionId ? applyVote(option, nextVote) : option,
          ),
        },
      },
    }));

    const { error } = await supabase.rpc('cast_vote', {
      p_option_id: optionId,
      p_value: nextVote ?? 0,
    });

    if (error) {
      // 되돌리고, 서버 상태로 다시 맞춘다.
      set((state) => ({
        detailByPlan: {
          ...state.detailByPlan,
          [planId]: { ...detail, options: previous },
        },
      }));
      await get().fetchPlanDetail(planId);
      throw new Error('투표하지 못했어요. 이미 마감된 투표일 수 있어요.');
    }
  },

  resolveTie: async (planId, optionId) => {
    const { error } = await supabase.rpc('resolve_tie_manually', {
      p_plan_id: planId,
      p_option_id: optionId,
    });

    // 함수가 한국어로 거절 사유를 말해 준다 ('방장만 고를 수 있어요' 등)
    if (error) throw new Error(error.message || '고르지 못했어요');

    await get().fetchPlanDetail(planId);
  },
}));

/** 낙관적 업데이트용 — 내 표만 바꾸고 집계를 손으로 맞춘다. */
function applyVote(option: PlanOptionWithStats, nextVote: VoteValue | null): PlanOptionWithStats {
  let { likes, dislikes } = option;

  if (option.myVote === 1) likes -= 1;
  if (option.myVote === -1) dislikes -= 1;
  if (nextVote === 1) likes += 1;
  if (nextVote === -1) dislikes += 1;

  return { ...option, likes, dislikes, score: likes - dislikes, myVote: nextVote };
}
