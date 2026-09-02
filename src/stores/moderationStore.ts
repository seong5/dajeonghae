import { create } from 'zustand';

import { activeFixtures } from '@/lib/fixtures';
import { supabase } from '@/lib/supabase';
import type { ReportReason, ReportTargetType } from '@/types/database';

// ============================================================
// 신고와 차단.
//
// App Store 지침 1.2 가 요구하는 두 기능이다
// (supabase/migrations/20260902060000_moderation.sql 머리말 참고).
//
// ★ 차단은 **표시에만** 영향을 준다. 투표 · 집계 · 확정은 차단을 모른다.
//   option_vote_counts 뷰가 security_invoker 라, 데이터 계층에서 가리면
//   차단한 사람에게만 득표가 달라지고 확정 결과가 화면과 어긋난다.
//   여기서 내주는 것은 "무엇을 가릴지" 뿐이고, 가리는 일은 화면이 한다.
//
// ★ 신고는 차단보다 강하다. 차단은 접고(보기 누르면 펼침), 신고는 아예 안 그린다.
//   신고 행 자체가 숨김 목록이라 별도 테이블이 없다 — 그래서 앱을 다시 켜도
//   가려진 상태가 유지된다.
// ============================================================

export interface BlockedProfile {
  id: string;
  /** 차단 당시 이름. 그 모임을 나가면 profiles 를 못 읽으므로 이것만 남는다. */
  nickname: string | null;
  createdAt: string;
}

export interface ReportInput {
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  detail?: string;
}

/** 신고한 대상을 담아 두는 키. 타입이 달라도 id 는 안 겹치지만, 읽는 사람을 위해 붙인다. */
const targetKey = (type: ReportTargetType, id: string) => `${type}:${id}`;

interface ModerationState {
  /** 내가 차단한 사람들 */
  blocked: BlockedProfile[];
  /** 내가 신고해서 가려 둔 것들 (`타입:id`) */
  hidden: Set<string>;
  loaded: boolean;

  fetchModeration: () => Promise<void>;
  report: (input: ReportInput) => Promise<void>;
  /** nickname 은 지금 읽을 수 있는 이름. 못 읽으면 null 로 넘긴다 (차단 목록에 남는다). */
  blockUser: (user: { id: string; nickname: string | null }) => Promise<void>;
  unblockUser: (userId: string) => Promise<void>;

  /** 화면이 쓰는 판정 두 개. 렌더 중에 매번 불리므로 가볍게 둔다. */
  isBlocked: (userId: string | null | undefined) => boolean;
  isHidden: (type: ReportTargetType, id: string) => boolean;

  /** 로그아웃·탈퇴 때 비운다. 다음 사람의 화면에 앞사람의 차단이 남으면 안 된다. */
  reset: () => void;
}

export const useModerationStore = create<ModerationState>((set, get) => ({
  blocked: [],
  hidden: new Set(),
  loaded: false,

  fetchModeration: async () => {
    const fixtures = activeFixtures();
    if (fixtures) {
      // 목업에는 신고·차단이 없다. 빈 상태가 곧 "아무것도 가리지 않음" 이다.
      set({ blocked: [], hidden: new Set(), loaded: true });
      return;
    }

    // 둘 다 못 읽어도 앱은 돌아가야 한다 — 가려지지 않을 뿐이다.
    // 그래서 throw 하지 않고 경고만 남긴다.
    const [blocks, reports] = await Promise.all([
      supabase
        .from('blocked_users')
        .select('blocked_id, nickname_snapshot, created_at')
        .order('created_at', { ascending: false }),
      supabase.from('reports').select('target_type, option_id, plan_id, event_id, group_id, target_user_id'),
    ]);

    if (blocks.error) {
      console.warn('차단 목록을 읽지 못했어요', blocks.error.code, blocks.error.message);
    }
    if (reports.error) {
      console.warn('신고 목록을 읽지 못했어요', reports.error.code, reports.error.message);
    }

    const blocked: BlockedProfile[] = (blocks.data ?? []).map((row) => ({
      id: row.blocked_id,
      nickname: row.nickname_snapshot,
      createdAt: row.created_at,
    }));

    const hidden = new Set<string>();
    for (const row of reports.data ?? []) {
      // 대상이 지워지면 FK 가 set null 이 된다(신고 기록은 남긴다). 그때는 가릴 것도 없다.
      const id =
        row.option_id ?? row.plan_id ?? row.event_id ?? row.group_id ?? row.target_user_id;
      if (id) hidden.add(targetKey(row.target_type, id));
    }

    set({ blocked, hidden, loaded: true });
  },

  report: async ({ targetType, targetId, reason, detail }) => {
    if (activeFixtures()) {
      throw new Error('목업 모드예요. 신고는 목업을 끈 뒤에 해 주세요.');
    }

    const { error } = await supabase.rpc('submit_report', {
      p_target_type: targetType,
      p_target_id: targetId,
      p_reason: reason,
      p_detail: detail?.trim() || null,
    });

    // submit_report 가 던지는 예외는 전부 한국어다 (남용 제한 · 대상 없음).
    if (error) throw new Error(error.message || '신고를 접수하지 못했어요');

    // 같은 대상을 두 번 신고해도 RPC 는 기존 id 를 돌려주므로 여기까지 온다.
    set((state) => {
      const hidden = new Set(state.hidden);
      hidden.add(targetKey(targetType, targetId));
      return { hidden };
    });
  },

  blockUser: async (user) => {
    if (activeFixtures()) {
      throw new Error('목업 모드예요. 차단은 목업을 끈 뒤에 해 주세요.');
    }

    const me = (await supabase.auth.getUser()).data.user;
    if (!me) throw new Error('로그인이 필요해요');

    const { error } = await supabase.from('blocked_users').insert({
      blocker_id: me.id,
      blocked_id: user.id,
      // 지금 읽을 수 있을 때 적어 둔다. 나중에 그 모임을 나가면 못 읽는다.
      nickname_snapshot: user.nickname,
    });

    // 23505 = 이미 차단한 사람. 사용자에게는 성공과 구분할 이유가 없다.
    if (error && error.code !== '23505') {
      throw new Error(error.message || '차단하지 못했어요');
    }

    set((state) =>
      state.blocked.some((row) => row.id === user.id)
        ? state
        : {
            blocked: [
              { id: user.id, nickname: user.nickname, createdAt: new Date().toISOString() },
              ...state.blocked,
            ],
          },
    );
  },

  unblockUser: async (userId) => {
    if (activeFixtures()) {
      throw new Error('목업 모드예요. 차단 해제는 목업을 끈 뒤에 해 주세요.');
    }

    const { error } = await supabase.from('blocked_users').delete().eq('blocked_id', userId);
    if (error) throw new Error(error.message || '차단을 풀지 못했어요');

    set((state) => ({ blocked: state.blocked.filter((row) => row.id !== userId) }));
  },

  isBlocked: (userId) => (userId ? get().blocked.some((row) => row.id === userId) : false),

  isHidden: (type, id) => get().hidden.has(targetKey(type, id)),

  reset: () => set({ blocked: [], hidden: new Set(), loaded: false }),
}));
