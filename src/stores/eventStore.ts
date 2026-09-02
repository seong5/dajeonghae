import { endOfMonth, startOfMonth } from 'date-fns';
import { create } from 'zustand';

import { activeFixtures } from '@/lib/fixtures';
import { supabase } from '@/lib/supabase';
import type { CalendarEvent } from '@/types/database';

// ============================================================
// 캘린더.
//
// 직접 등록한 일정과 투표로 확정된 일정(source='decision')을 함께 보여 줍니다.
// RLS 가 "내 일정 + 내가 속한 그룹의 일정" 만 내려 주므로 앱에서 따로 거를 필요가 없습니다.
// ============================================================

export interface CreateEventInput {
  title: string;
  startsAt: Date;
  endsAt: Date;
  /** null 이면 나만 보는 개인 일정 */
  groupId?: string | null;
  memo?: string | null;
  locationName?: string | null;
  address?: string | null;
  allDay?: boolean;
}

/** 홈의 「곧 만나요」 한 건. 그룹 이름을 같이 들고 온다. */
export interface UpcomingEvent extends CalendarEvent {
  group: { name: string } | null;
}

/**
 * 홈이 보여 주는 약속 개수.
 *
 * 첫 건은 날짜 블록이 달린 큰 카드, 둘째는 한 줄로 눕습니다. 셋부터는 홈이 감당할
 * 세로 공간이 없어 「전체 보기」로 캘린더에 넘깁니다.
 */
const UPCOMING_LIMIT = 2;

interface EventState {
  events: CalendarEvent[];
  loading: boolean;
  /** 마지막으로 불러온 달 (yyyy-MM) */
  loadedMonth: string | null;
  /** 지금 이후로 가장 가까운 일정 몇 건. 아직 안 읽었거나 없으면 빈 배열. */
  upcoming: UpcomingEvent[];

  fetchMonth: (month: Date) => Promise<void>;
  /** 홈 전용. 달 단위가 아니라 "다음 몇 건" 이라 fetchMonth 로는 답이 안 나온다. */
  fetchUpcoming: () => Promise<void>;
  createEvent: (input: CreateEventInput) => Promise<CalendarEvent>;
  deleteEvent: (eventId: string) => Promise<void>;
  findConflicts: (
    startsAt: Date,
    endsAt: Date,
    excludeEventId?: string,
  ) => Promise<CalendarEvent[]>;
  countConflictingMembers: (groupId: string, startsAt: Date, endsAt: Date) => Promise<number>;
}

export const useEventStore = create<EventState>((set) => ({
  events: [],
  loading: false,
  loadedMonth: null,
  upcoming: [],

  fetchMonth: async (month) => {
    const fixtures = activeFixtures();
    if (fixtures) {
      // 목업 일정은 "오늘 기준" 으로 만들어져 있어 이번 달에만 나온다.
      const from = startOfMonth(month);
      const to = endOfMonth(month);
      set({
        events: fixtures.events.filter(
          (event) => new Date(event.starts_at) < to && new Date(event.ends_at) > from,
        ),
        loadedMonth: `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}`,
        loading: false,
      });
      return;
    }

    set({ loading: true });
    try {
      const from = startOfMonth(month);
      const to = endOfMonth(month);

      // 달 경계에 걸친 일정도 보이도록 "겹치는" 조건으로 가져온다.
      const { data, error } = await supabase
        .from('events')
        .select('*')
        .lt('starts_at', to.toISOString())
        .gt('ends_at', from.toISOString())
        .order('starts_at', { ascending: true });

      if (error) {
        // 원문을 안 남기면 콘솔에 한국어 한 줄만 남고 원인 흔적이 사라진다.
        console.warn('일정을 불러오지 못했어요', error.code, error.message, error.hint);
        throw new Error('일정을 불러오지 못했어요');
      }

      set({
        events: data ?? [],
        loadedMonth: `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}`,
      });
    } finally {
      set({ loading: false });
    }
  },

  fetchUpcoming: async () => {
    const fixtures = activeFixtures();
    if (fixtures) {
      const now = Date.now();
      const next = fixtures.events
        .filter((event) => new Date(event.starts_at).getTime() >= now)
        .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
        .slice(0, UPCOMING_LIMIT);
      set({
        upcoming: next.map((event) => {
          const group = event.group_id
            ? (fixtures.groups.find((candidate) => candidate.id === event.group_id) ?? null)
            : null;
          return { ...event, group: group && { name: group.name } };
        }),
      });
      return;
    }

    // RLS 가 "내 일정 + 내가 속한 그룹 일정" 만 내려 주므로 앱에서 따로 거를 게 없다.
    // 한 줄 리터럴이어야 supabase-js 가 결과 타입을 추론한다.
    const { data, error } = await supabase
      .from('events')
      .select('*, group:groups(name)')
      .gte('starts_at', new Date().toISOString())
      .order('starts_at', { ascending: true })
      .limit(UPCOMING_LIMIT);

    if (error) {
      // 홈의 한 카드일 뿐이라 던지지 않는다. 화면 전체를 비울 이유가 없다.
      console.warn('다가오는 약속을 불러오지 못했어요', error.code, error.message, error.hint);
      return;
    }

    set({ upcoming: data ?? [] });
  },

  createEvent: async (input) => {
    const { data: auth } = await supabase.auth.getUser();
    const userId = auth.user?.id;
    if (!userId) throw new Error('로그인이 필요해요');

    const title = input.title.trim();
    if (!title) throw new Error('일정 이름을 적어 주세요');
    if (input.endsAt <= input.startsAt) throw new Error('끝나는 시각이 시작보다 빨라요');

    const { data, error } = await supabase
      .from('events')
      .insert({
        owner_id: userId,
        group_id: input.groupId ?? null,
        title,
        memo: input.memo?.trim() || null,
        location_name: input.locationName?.trim() || null,
        address: input.address?.trim() || null,
        starts_at: input.startsAt.toISOString(),
        ends_at: input.endsAt.toISOString(),
        all_day: input.allDay ?? false,
        source: 'manual',
      })
      .select()
      .single();

    // P0002 는 금칙어 트리거다 (20260902060300_banned_words.sql).
    // DB 가 한국어로 말해 주므로 그대로 올린다.
    if (error?.code === 'P0002') throw new Error(error.message);
    if (error) throw new Error('일정을 만들지 못했어요');

    // 캘린더 화면의 겹침 감지가 "시작 시각순" 을 전제로 하므로 정렬을 유지한다.
    set((state) => ({
      events: [...state.events, data].sort(
        (a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime(),
      ),
    }));

    return data;
  },

  deleteEvent: async (eventId) => {
    const { error } = await supabase.from('events').delete().eq('id', eventId);
    if (error) throw new Error('일정을 지우지 못했어요');

    set((state) => ({ events: state.events.filter((event) => event.id !== eventId) }));
  },

  findConflicts: async (startsAt, endsAt, excludeEventId) => {
    const { data, error } = await supabase.rpc('find_event_conflicts', {
      p_starts_at: startsAt.toISOString(),
      p_ends_at: endsAt.toISOString(),
      p_exclude_event_id: excludeEventId ?? null,
    });

    if (error) {
      console.warn('겹치는 일정을 확인하지 못했어요', error.message);
      return [];
    }
    return data ?? [];
  },

  countConflictingMembers: async (groupId, startsAt, endsAt) => {
    const { data, error } = await supabase.rpc('count_conflicting_members', {
      p_group_id: groupId,
      p_starts_at: startsAt.toISOString(),
      p_ends_at: endsAt.toISOString(),
    });

    if (error) {
      console.warn('겹치는 멤버 수를 확인하지 못했어요', error.message);
      return 0;
    }
    return data ?? 0;
  },
}));
