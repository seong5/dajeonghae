import { create } from 'zustand';

import { activeFixtures } from '@/lib/fixtures';
import { reportError } from '@/lib/report';
import { supabase } from '@/lib/supabase';
import type { Json, NotificationKind } from '@/types/database';

// ============================================================
// 알림함.
//
// notification_queue 는 원래 "발송 큐" 라서 status 는 pending|sent|failed —
// 읽음 여부가 아닙니다. 읽음은 20260812062444 마이그레이션에서 넣은 read_at 이 담습니다.
// (RLS 로 본인 행만, 컬럼 권한으로 read_at 만 고칠 수 있게 좁혀 두었습니다.)
// ============================================================

/** 한 번에 가져오는 개수. 알림함은 무한 스크롤 없이 최근 것만 보여 준다. */
const PAGE_SIZE = 50;

export interface NotificationItem {
  id: number;
  kind: NotificationKind;
  /**
   * kind='resolved' 안에는 "정해졌어요" 와 "못 정했어요" 가 함께 들어온다.
   * DB 가 data.outcome 으로만 구분하므로 화면도 이 값을 봐야 한다.
   */
  outcome: string | null;
  title: string;
  body: string;
  planId: string | null;
  groupId: string | null;
  /** 그룹을 이미 나갔으면 RLS 에 막혀 null 이 된다. */
  groupName: string | null;
  createdAt: string;
  readAt: string | null;
}

interface NotificationState {
  items: NotificationItem[];
  loading: boolean;

  fetchNotifications: () => Promise<void>;
  markRead: (id: number) => Promise<void>;
  markAllRead: () => Promise<void>;
}

/** 안 읽은 개수 — 탭 배지에서 쓴다. */
export const selectUnreadCount = (state: NotificationState): number =>
  state.items.reduce((count, item) => (item.readAt === null ? count + 1 : count), 0);

export const useNotificationStore = create<NotificationState>((set, get) => ({
  items: [],
  loading: false,

  fetchNotifications: async () => {
    const fixtures = activeFixtures();
    if (fixtures) {
      set({ items: fixtures.notifications, loading: false });
      return;
    }

    set({ loading: true });
    try {
      const { data, error } = await supabase
        .from('notification_queue')
        // 한 줄 리터럴이어야 supabase-js 가 결과 타입을 추론한다. 쪼개 붙이면 any 가 된다.
        .select(
          'id, kind, title, body, data, plan_id, created_at, read_at, decision_plans(group_id, groups(name))',
        )
        .order('created_at', { ascending: false })
        .limit(PAGE_SIZE);

      if (error) {
        // 원문을 안 남기면 콘솔에 한국어 한 줄만 남고 원인 흔적이 사라진다.
        reportError('알림을 불러오지 못했어요', error);
        throw new Error('알림을 불러오지 못했어요');
      }

      set({
        items: (data ?? []).map((row) => ({
          id: row.id,
          kind: row.kind,
          outcome: readString(row.data, 'outcome'),
          title: row.title,
          body: row.body,
          planId: row.plan_id,
          // 그룹을 나가 조인이 막히면 payload 에 실려 온 값으로 버틴다.
          groupId: row.decision_plans?.group_id ?? readString(row.data, 'groupId'),
          groupName: row.decision_plans?.groups?.name ?? null,
          createdAt: row.created_at,
          readAt: row.read_at,
        })),
      });
    } finally {
      set({ loading: false });
    }
  },

  markRead: async (id) => {
    const target = get().items.find((item) => item.id === id);
    if (!target || target.readAt !== null) return;

    const now = new Date().toISOString();
    // 눌렀으면 바로 화면을 떠나므로 점이 늦게 사라지면 안 된다. 먼저 지우고 뒤에서 저장한다.
    set((state) => ({
      items: state.items.map((item) => (item.id === id ? { ...item, readAt: now } : item)),
    }));

    // 목업 모드에서는 목업 쪽도 같이 고쳐야 화면을 다시 열어도 읽음이 유지된다.
    const fixtures = activeFixtures();
    if (fixtures) {
      fixtures.notifications = fixtures.notifications.map((item) =>
        item.id === id ? { ...item, readAt: now } : item,
      );
      return;
    }

    const { error } = await supabase
      .from('notification_queue')
      .update({ read_at: now })
      .eq('id', id);

    if (error) {
      set((state) => ({
        items: state.items.map((item) => (item.id === id ? { ...item, readAt: null } : item)),
      }));
    }
  },

  markAllRead: async () => {
    const unread = get().items.filter((item) => item.readAt === null);
    if (unread.length === 0) return;

    const now = new Date().toISOString();
    const previous = get().items;
    set({ items: previous.map((item) => (item.readAt ? item : { ...item, readAt: now })) });

    const fixtures = activeFixtures();
    if (fixtures) {
      fixtures.notifications = fixtures.notifications.map((item) =>
        item.readAt ? item : { ...item, readAt: now },
      );
      return;
    }

    // RLS 가 본인 행으로 이미 좁히지만, 필터 없는 update 는 보내지 않는다.
    const { error } = await supabase
      .from('notification_queue')
      .update({ read_at: now })
      .is('read_at', null);

    if (error) {
      set({ items: previous });
      throw new Error('읽음 표시를 하지 못했어요');
    }
  },
}));

/** jsonb 에서 문자열 하나를 안전하게 꺼낸다. */
function readString(data: Json, key: string): string | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const value = (data as Record<string, Json>)[key];
  return typeof value === 'string' ? value : null;
}
