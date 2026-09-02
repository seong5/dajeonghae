import { create } from 'zustand';

import { activeFixtures } from '@/lib/fixtures';
import { toDate } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import type {
  DecisionPlan,
  PlanKind,
  PlanOption,
  PlanStatus,
  PlanVoteProgress,
  Profile,
  ResolutionRule,
  VoteValue,
} from '@/types/database';

// ============================================================
// 정하기 상태.
//
// 사용자에게는 "정하기" 로만 부릅니다 — 좋아요/싫어요는 정하는 *수단*이고,
// 확정 경로 셋 중 둘(싫어요 최소 자동확정 · 방장의 동점 선택)은 투표가 아니기 때문입니다.
// "투표" 라는 말은 표를 누르는 행위를 가리킬 때만 씁니다.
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

/**
 * 목록용 플랜. 확정된 후보를 함께 들고 온다 —
 * 그룹 홈에서 "무엇으로 정해졌는지" 를 보려면 제목만으로는 부족하다.
 */
export interface PlanSummary extends DecisionPlan {
  confirmed: Pick<
    PlanOption,
    'title' | 'place_name' | 'road_address' | 'address' | 'starts_at'
  > | null;
  /**
   * 진행 상황. **아직 안 끝난 정하기에만 채워진다** — 끝난 것에는 뜻이 없고,
   * 그룹이 오래돼도 조회량이 안 늘게 하려는 것이기도 하다.
   * null 은 "0" 이 아니라 "모른다" 다. 화면은 이때 막대를 아예 그리지 않는다.
   */
  progress: PlanProgress | null;
}

/** plan_vote_progress 뷰에서 plan_id 를 뺀 나머지. */
export type PlanProgress = Omit<PlanVoteProgress, 'plan_id'>;

/**
 * 그룹을 가로질러 읽은, 아직 안 끝난 정하기.
 *
 * 홈의 「내가 할 일」이 쓴다. 어느 그룹 것인지 말해 줘야 해서 그룹 이름을 같이 들고 온다.
 * 무엇이 "내 할 일" 인지 판정하는 규칙은 여기 두지 않는다 —
 * 방장 여부를 봐야 해서 groupStore 가 필요하고, 그건 화면 쪽(features/home/tasks.ts) 일이다.
 */
export interface OpenPlan extends DecisionPlan {
  group: { name: string } | null;
  progress: PlanProgress | null;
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
  plansByGroup: Record<string, PlanSummary[]>;
  detailByPlan: Record<string, PlanDetail>;
  loadingPlanIds: string[];
  /** 내가 속한 모든 그룹의 open·tie 정하기. 홈에서만 쓴다. */
  openPlans: OpenPlan[];

  fetchPlans: (groupId: string) => Promise<void>;
  /** 홈 전용. plansByGroup 은 그룹에 들어가야 채워지므로 이걸로는 답이 안 나온다. */
  fetchMyTasks: () => Promise<void>;
  createPlan: (input: CreatePlanInput) => Promise<DecisionPlan>;
  cancelPlan: (planId: string, groupId: string) => Promise<void>;
  /**
   * 취소를 무른다 — cancelled_from 에 적힌 취소 직전 상태로 되돌린다.
   *
   * closesAt 은 마감이 이미 지난 정하기를 다시 열 때만 준다. 안 주고 부르면
   * 마감이 지났는지 여기서 보고, 지났으면 던져서 화면이 마감을 다시 받게 한다.
   */
  reopenPlan: (planId: string, groupId: string, closesAt?: Date) => Promise<void>;
  /** 생성자 또는 방장만 (rls.sql 「plans: 생성자 또는 방장만 수정」). open·tie 에서만 부른다. */
  updatePlan: (
    planId: string,
    groupId: string,
    patch: { title?: string; closesAt?: Date },
  ) => Promise<void>;
  /** 생성자 또는 방장만. 후보·표·알림과 확정된 캘린더 일정까지 cascade 로 함께 지워진다. */
  deletePlan: (planId: string, groupId: string) => Promise<void>;

  fetchPlanDetail: (planId: string) => Promise<void>;
  addOption: (input: AddOptionInput) => Promise<void>;
  /** 여러 후보를 한 번에. 정하기를 만들면서 후보를 미리 담을 때 쓴다. */
  addOptions: (planId: string, inputs: AddOptionInput[]) => Promise<void>;
  removeOption: (planId: string, optionId: string) => Promise<void>;

  vote: (planId: string, optionId: string, value: VoteValue) => Promise<void>;
  resolveTie: (planId: string, optionId: string) => Promise<void>;
}

/**
 * reopenPlan 이 "마감을 다시 받아 와야 한다" 고 알리는 문구.
 *
 * 화면이 이 갈림길을 스스로 판정하면 마감 판정 규칙이 두 곳에 생기고 언젠가 한쪽만
 * 고쳐진다. 규칙은 스토어에 두고, 화면은 이 상수로 알아본다 — 사용자에게 그대로
 * 보여도 되는 문구라 따로 만들 것도 없다.
 */
export const REOPEN_NEEDS_DEADLINE = '마감 시각이 지났어요. 마감을 다시 정해 주세요';

export const usePlanStore = create<PlanState>((set, get) => ({
  plansByGroup: {},
  detailByPlan: {},
  loadingPlanIds: [],
  openPlans: [],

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
      // 한 줄 리터럴이어야 supabase-js 가 결과 타입을 추론한다. 쪼개 붙이면 any 가 된다.
      .select('*, confirmed:options!decision_plans_confirmed_option_fkey(title, place_name, road_address, address, starts_at)')
      .eq('group_id', groupId)
      .order('closes_at', { ascending: false });

    if (error) throw new Error('정하기를 불러오지 못했어요');

    const plans = data ?? [];
    const progressByPlan = await fetchProgress(plans);

    set((state) => ({
      plansByGroup: {
        ...state.plansByGroup,
        [groupId]: plans.map((plan) => ({
          ...plan,
          progress: progressByPlan.get(plan.id) ?? null,
        })),
      },
    }));
  },

  fetchMyTasks: async () => {
    const fixtures = activeFixtures();
    if (fixtures) {
      const groupName = new Map(fixtures.groups.map((group) => [group.id, group.name]));
      set({
        openPlans: Object.values(fixtures.plansByGroup)
          .flat()
          .filter((plan) => plan.status === 'open' || plan.status === 'tie')
          .sort((a, b) => a.closes_at.localeCompare(b.closes_at))
          .map((plan) => ({
            ...plan,
            group: { name: groupName.get(plan.group_id) ?? '' },
          })),
      });
      return;
    }

    // RLS 가 내 그룹으로 이미 제한한다 — group_id 목록을 앱에서 만들 필요가 없다.
    // 한 줄 리터럴이어야 supabase-js 가 결과 타입을 추론한다.
    const { data, error } = await supabase
      .from('decision_plans')
      .select('*, group:groups(name)')
      .in('status', ['open', 'tie'])
      .order('closes_at', { ascending: true });

    if (error) {
      // 홈의 한 섹션일 뿐이라 던지지 않는다.
      console.warn('할 일을 불러오지 못했어요', error.code, error.message, error.hint);
      return;
    }

    const plans = data ?? [];
    const progressByPlan = await fetchProgress(plans);

    set({
      openPlans: plans.map((plan) => ({
        ...plan,
        progress: progressByPlan.get(plan.id) ?? null,
      })),
    });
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

    // P0002 = 금칙어. DB 문구를 그대로 올린다 (아래 updatePlan 도 같다).
    if (error?.code === 'P0002') throw new Error(error.message);
    if (error) throw new Error('정하기를 만들지 못했어요');

    await get().fetchPlans(input.groupId);
    return data;
  },

  cancelPlan: async (planId, groupId) => {
    // 상태 조건이 update 에 붙어 있어야 한다. 확인 시트를 열어 둔 사이 closes_at 이
    // 지나면 매분 도는 cron 이 먼저 확정해 버리는데, 조건 없이 덮으면 status 만
    // 'cancelled' 가 되고 confirm_plan_option() 이 만든 events 행은 그대로 남는다
    // — 정하기는 취소됐는데 캘린더에는 약속이 있는 유령이 생긴다.
    const { data, error } = await supabase
      .from('decision_plans')
      .update({ status: 'cancelled' })
      .eq('id', planId)
      .in('status', ['open', 'tie'])
      .select('id')
      .maybeSingle();

    if (error) throw new Error('정하기를 취소하지 못했어요');
    if (!data) throw new Error('그 사이 마감돼서 결과가 나왔어요');

    await get().fetchPlans(groupId);
  },

  reopenPlan: async (planId, groupId, closesAt) => {
    const plan = get().detailByPlan[planId]?.plan;

    // cancelled_from 은 취소할 때 트리거가 찍어 둔 "취소 직전 상태" 다.
    // tie 를 open 으로 되살리면 방장이 고르던 단계가 사라지고, closes_at 이 이미
    // 지났으므로 1분 뒤 cron 이 같은 동점을 다시 만들어 낸다.
    const back = plan?.cancelled_from ?? 'open';

    const patch: { status: PlanStatus; closes_at?: string } = { status: back };

    if (closesAt) {
      // updatePlan 과 같은 규칙.
      if (closesAt.getTime() <= Date.now()) throw new Error('마감 시각은 지금보다 뒤여야 해요');
      patch.closes_at = closesAt.toISOString();
    } else if (back === 'open' && plan && toDate(plan.closes_at).getTime() <= Date.now()) {
      // 마감이 지난 채로 열면 1분 안에 cron 이 확정해 버린다. 화면이 마감을 다시 받아 온다.
      throw new Error(REOPEN_NEEDS_DEADLINE);
    }

    const { data, error } = await supabase
      .from('decision_plans')
      .update(patch)
      .eq('id', planId)
      .eq('status', 'cancelled')
      .select('id')
      .maybeSingle();

    if (error) throw new Error('정하기를 다시 열지 못했어요');
    if (!data) throw new Error('이미 다시 열려 있어요');

    // 상세도 같이 읽는다 — 목록만 읽으면 지금 보고 있는 화면의 status 가 안 바뀐다.
    await Promise.all([get().fetchPlanDetail(planId), get().fetchPlans(groupId)]);
  },

  updatePlan: async (planId, groupId, patch) => {
    const next: { title?: string; closes_at?: string } = {};

    if (patch.title !== undefined) {
      // createPlan 과 같은 규칙을 쓴다.
      const title = patch.title.trim();
      if (!title) throw new Error('무엇을 정할지 적어 주세요');
      if (title.length > 60) throw new Error('제목은 60자까지 쓸 수 있어요');
      next.title = title;
    }

    if (patch.closesAt !== undefined) {
      // 과거로 당기면 저장하자마자 cron 이 확정해 버린다.
      if (patch.closesAt.getTime() <= Date.now()) {
        throw new Error('마감 시각은 지금보다 뒤여야 해요');
      }
      next.closes_at = patch.closesAt.toISOString();
    }

    if (Object.keys(next).length === 0) return;

    const { error } = await supabase.from('decision_plans').update(next).eq('id', planId);
    if (error?.code === 'P0002') throw new Error(error.message);
    if (error) throw new Error('정하기를 고치지 못했어요');

    await Promise.all([get().fetchPlans(groupId), get().fetchPlanDetail(planId)]);
  },

  deletePlan: async (planId, groupId) => {
    const { error } = await supabase.from('decision_plans').delete().eq('id', planId);
    if (error) throw new Error('정하기를 지우지 못했어요');

    // 지워진 플랜의 상세는 들고 있어 봐야 화면이 없는 걸 가리킨다.
    set((state) => {
      const { [planId]: _removed, ...rest } = state.detailByPlan;
      return { detailByPlan: rest };
    });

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

      // 원본을 버리면 원인을 못 찾는다. 이 화면은 푸시를 눌러 바로 들어오는 자리라
      // 세션이 막 복원된 직후에 조회가 나가고, 그때 나는 실패는 코드로만 갈린다 —
      // PGRST116(권한 없음/0행) · PGRST303(시계 어긋남) · 42501(정책). 다른 스토어와 같은 형식.
      if (planResult.error) {
        const { code, message, hint } = planResult.error;
        console.warn('정하기를 불러오지 못했어요', code, message, hint);
        throw new Error('정하기를 불러오지 못했어요');
      }
      if (optionsResult.error) {
        const { code, message, hint } = optionsResult.error;
        console.warn('후보를 불러오지 못했어요', code, message, hint);
        throw new Error('후보를 불러오지 못했어요');
      }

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
    const userId = await requireUserId();

    const { error } = await supabase.from('options').insert(toOptionRow(userId, input));
    if (error) throw optionInsertError(error);

    await get().fetchPlanDetail(input.planId);
  },

  addOptions: async (planId, inputs) => {
    if (inputs.length === 0) return;
    const userId = await requireUserId();

    // 한 번에 넣고 한 번만 다시 읽는다. 건별로 addOption 을 부르면 왕복이 개수의 두 배가 된다.
    const { error } = await supabase
      .from('options')
      .insert(inputs.map((input) => toOptionRow(userId, { ...input, planId })));

    if (error) throw optionInsertError(error);

    await get().fetchPlanDetail(planId);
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
      throw new Error('투표하지 못했어요. 이미 마감됐을 수 있어요.');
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

/**
 * 목록에 얹을 진행 상황을 읽어 온다.
 *
 * **아직 안 끝난 정하기만** 묻는다. 끝난 것에는 진행률이라는 개념이 없고, 그래야 그룹이
 * 오래돼도 이 조회가 안 무거워진다. 물어볼 게 없으면 왕복 자체를 건너뛴다.
 *
 * 실패해도 던지지 않는다. 목록은 이미 손에 있는데 부가 정보 하나 때문에 화면 전체를
 * 비우는 건 손해다. 원인만 남기고 progress 없이 간다 (화면은 막대를 안 그린다).
 */
async function fetchProgress(plans: { id: string; status: string }[]) {
  const openIds = plans
    .filter((plan) => plan.status === 'open' || plan.status === 'tie')
    .map((plan) => plan.id);

  const byPlan = new Map<string, PlanProgress>();
  if (openIds.length === 0) return byPlan;

  const { data, error } = await supabase
    .from('plan_vote_progress')
    .select('*')
    .in('plan_id', openIds);

  if (error) {
    console.warn('정하기 진행 상황을 불러오지 못했어요', error.code, error.message, error.hint);
    return byPlan;
  }

  for (const { plan_id, ...progress } of data ?? []) {
    byPlan.set(plan_id, progress);
  }
  return byPlan;
}

async function requireUserId(): Promise<string> {
  const { data: auth } = await supabase.auth.getUser();
  const userId = auth.user?.id;
  if (!userId) throw new Error('로그인이 필요해요');
  return userId;
}

/** 후보 한 건을 options 행으로. 단건과 배치가 같은 모양을 쓰도록 한곳에 둔다. */
function toOptionRow(userId: string, input: AddOptionInput) {
  const title = input.title.trim();
  if (!title) throw new Error('후보 이름을 적어 주세요');
  if (title.length > 60) throw new Error('후보 이름은 60자까지 쓸 수 있어요');

  return {
    plan_id: input.planId,
    title,
    memo: input.memo?.trim() || null,
    created_by: userId,
    starts_at: input.startsAt ? input.startsAt.toISOString() : null,
    ends_at: input.endsAt ? input.endsAt.toISOString() : null,
    ...(input.place ?? {}),
  };
}

function optionInsertError(error: { code?: string; message?: string }): Error {
  // 같은 plan 에 같은 장소를 두 번 올리면 유니크 인덱스에 걸린다.
  if (error.code === '23505') return new Error('이미 올라온 후보예요');
  // P0002 는 금칙어 트리거다 (20260902060300_banned_words.sql).
  // DB 가 한국어로 말해 주므로 그대로 올린다 — 아래 문구로 뭉개면 마감된 줄 안다.
  if (error.code === 'P0002' && error.message) return new Error(error.message);
  // RLS 가 막았다면 대개 마감된 투표다.
  return new Error('후보를 등록하지 못했어요. 이미 마감된 정하기일 수 있어요.');
}

/** 낙관적 업데이트용 — 내 표만 바꾸고 집계를 손으로 맞춘다. */
function applyVote(option: PlanOptionWithStats, nextVote: VoteValue | null): PlanOptionWithStats {
  let { likes, dislikes } = option;

  if (option.myVote === 1) likes -= 1;
  if (option.myVote === -1) dislikes -= 1;
  if (nextVote === 1) likes += 1;
  if (nextVote === -1) dislikes += 1;

  return { ...option, likes, dislikes, score: likes - dislikes, myVote: nextVote };
}
