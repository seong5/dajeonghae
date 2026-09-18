import { Ionicons } from '@expo/vector-icons';
import { addMonths, format, isSameMonth, startOfMonth } from 'date-fns';
import { ko } from 'date-fns/locale';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Badge, Button, Loading, Screen } from '@/components/ui';
import { planOfEvent } from '@/features/calendar/eventTarget';
import { MonthGrid, dayKey } from '@/features/calendar/MonthGrid';
import { ReportSheet, maskedTitle, type ReportTarget } from '@/features/moderation';
import { formatDayLabel, formatEventWhen, toDate } from '@/lib/format';
import { useEventStore } from '@/stores/eventStore';
import { useModerationStore } from '@/stores/moderationStore';
import type { CalendarEvent } from '@/types/database';

export default function CalendarScreen() {
  const router = useRouter();
  const events = useEventStore((state) => state.events);
  const loading = useEventStore((state) => state.loading);
  const fetchMonth = useEventStore((state) => state.fetchMonth);

  // 그룹 일정만 신고 대상이다. 개인 일정은 나만 보므로 신고할 상대가 없다.
  const isBlocked = useModerationStore((state) => state.isBlocked);
  const isHidden = useModerationStore((state) => state.isHidden);
  useModerationStore((state) => state.blocked);
  useModerationStore((state) => state.hidden);
  const [reporting, setReporting] = useState<ReportTarget | null>(null);

  // 확정된 약속에서 「열기」로 들어오면 그 날짜를 펴 놓는다 (features/plan/MeetAtCard).
  // 탭이라 화면이 살아 있는 채로 다시 들어올 수 있어서, 초기값만이 아니라 변화도 본다.
  const { date } = useLocalSearchParams<{ date?: string }>();
  const requested = parseDayParam(date);

  const [month, setMonth] = useState(() => requested ?? new Date());
  const [selected, setSelected] = useState(() => requested ?? new Date());

  // 의존성이 requested 가 아니라 date 인 것은 일부러다 — parseDayParam 은 매 렌더마다
  // 새 Date 를 만들어서 requested 를 넣으면 무한히 다시 돈다. 문자열이 바뀔 때만 맞춘다.
  useEffect(() => {
    const next = parseDayParam(date);
    if (!next) return;
    setSelected(next);
    setMonth(startOfMonth(next));
  }, [date]);

  // 스토어는 실패하면 던진다. 잡지 않으면 uncaught rejection 이 되고, 그냥 삼키면
  // "이 달은 비었다" 는 거짓말이 된다 — 둘을 구별한다. (홈 화면과 같은 처방)
  const [loadFailed, setLoadFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      await fetchMonth(month);
      setLoadFailed(false);
    } catch {
      // 원인은 eventStore 가 이미 console.warn 으로 남겼다.
      setLoadFailed(true);
    }
  }, [fetchMonth, month]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // 확정 일정만 갈 곳이 있다. 판정은 홈의 「곧 만나요」와 같은 헬퍼를 쓴다.
  const openPlanOf = (event: CalendarEvent) => {
    const target = planOfEvent(event);
    if (!target) return undefined;

    return () =>
      router.push({
        pathname: '/group/[id]/plan/[planId]',
        params: { id: target.groupId, planId: target.planId },
      });
  };

  const conflicting = useMemo(() => findOverlaps(events), [events]);
  const eventsByDay = useMemo(() => groupByDayKey(events), [events]);

  const selectedEvents = eventsByDay.get(dayKey(selected)) ?? [];

  // 달을 넘기면 선택도 옮긴다. 안 그러면 고른 날이 그리드 밖에 남는다.
  const goToMonth = (next: Date) => {
    setMonth(next);
    const today = new Date();
    setSelected(isSameMonth(next, today) ? today : startOfMonth(next));
  };

  // 앞뒤 달 날짜를 탭하면 그 달로 넘어가면서 그 날이 선택된다.
  const handleSelect = (day: Date) => {
    setSelected(day);
    if (!isSameMonth(day, month)) setMonth(day);
  };

  return (
    <Screen edges={['left', 'right']}>
      {/* 헤더는 화면 폭을 꽉 채워야 해서 Screen 의 좌우 여백을 상쇄한다. */}
      <View className="-mx-5 -mt-4 h-14 flex-row items-center border-b border-surface-border bg-surface px-5">
        <Pressable
          onPress={() => goToMonth(addMonths(month, -1))}
          hitSlop={12}
          accessibilityLabel="지난 달"
        >
          <Ionicons name="chevron-back" size={20} color="#6B7280" />
        </Pressable>

        <Text className="flex-1 text-center text-[17px] font-bold text-ink">
          {format(month, 'yyyy년 M월', { locale: ko })}
        </Text>

        <Pressable
          onPress={() => goToMonth(addMonths(month, 1))}
          hitSlop={12}
          accessibilityLabel="다음 달"
        >
          <Ionicons name="chevron-forward" size={20} color="#6B7280" />
        </Pressable>
      </View>

      <MonthGrid
        month={month}
        selected={selected}
        onSelect={handleSelect}
        eventsByDay={eventsByDay}
      />

      <View className="-mx-5 h-px bg-surface-border" />

      {loading && events.length === 0 ? (
        <Loading />
      ) : loadFailed && events.length === 0 ? (
        <EmptyMonth failed onAction={() => void load()} />
      ) : events.length === 0 ? (
        // 그 달이 통째로 비었을 때. 그리드는 그대로 두고 아래만 바꾼다.
        <EmptyMonth onAction={() => router.push('/event/new')} />
      ) : (
        <ScrollView
          className="flex-1"
          contentContainerClassName="gap-2.5 pb-28 pt-4"
          showsVerticalScrollIndicator={false}
        >
          <Text className="text-[15px] font-bold text-ink">{formatDayLabel(selected)}</Text>

          {selectedEvents.length === 0 ? (
            <Text className="py-6 text-center text-sm text-ink-subtle">
              이 날은 일정이 없어요
            </Text>
          ) : (
            <>
              {/* 겹침은 카드마다 반복해 적지 않고 그 날 위에 한 번만 알린다. */}
              {selectedEvents.some((event) => conflicting.has(event.id)) ? (
                <View className="flex-row items-center gap-2 rounded-2xl border border-brand-200 bg-brand-100 px-3.5 py-3">
                  <Ionicons name="alert-circle-outline" size={17} color="#932E19" />
                  <Text className="text-[13px] font-semibold text-brand-800">
                    비슷한 시간에 다른 일정이 있어요
                  </Text>
                </View>
              ) : null}

              {selectedEvents.map((event) =>
                // 신고한 일정은 그리지 않는다 (차단은 제목만 가린다).
                isHidden('event', event.id) ? null : (
                  <EventCard
                    key={event.id}
                    event={event}
                    conflicting={conflicting.has(event.id)}
                    blocked={isBlocked(event.owner_id)}
                    onOpenPlan={openPlanOf(event)}
                    onReport={
                      event.group_id === null
                        ? undefined
                        : () => setReporting({ type: 'event', id: event.id })
                    }
                  />
                ),
              )}
            </>
          )}
        </ScrollView>
      )}

      <ReportSheet target={reporting} onClose={() => setReporting(null)} />

      <View className="absolute bottom-6 right-5">
        <Pressable
          onPress={() => router.push('/event/new')}
          accessibilityLabel="일정 추가"
          className="h-14 w-14 items-center justify-center rounded-full bg-brand-500 active:bg-brand-600"
        >
          <Ionicons name="add" size={26} color="#FFFFFF" />
        </Pressable>
      </View>
    </Screen>
  );
}

/** 달이 비었을 때. failed 면 "못 불러왔다" 쪽으로 얼굴을 바꾼다. */
function EmptyMonth({ failed = false, onAction }: { failed?: boolean; onAction: () => void }) {
  return (
    <View className="flex-1 items-center justify-center gap-3.5 px-10 pb-20">
      <Ionicons
        name={failed ? 'cloud-offline-outline' : 'calendar-outline'}
        size={48}
        color="#FFC7B8"
      />
      <Text className="text-lg font-bold text-ink">
        {failed ? '일정을 불러오지 못했어요' : '이 달은 아직 비어 있어요'}
      </Text>
      <Text className="text-center text-sm leading-6 text-ink-muted">
        {failed
          ? `잠깐 연결이 흔들렸나 봐요.\n조금 뒤에 다시 시도해 주세요.`
          : `그룹에서 정해진 일정이 여기 모여요.\n직접 일정을 넣을 수도 있어요.`}
      </Text>
      <Button
        label={failed ? '다시 시도' : '일정 추가하기'}
        variant="secondary"
        onPress={onAction}
        className="mt-1"
      />
    </View>
  );
}

function EventCard({
  event,
  conflicting,
  blocked,
  onOpenPlan,
  onReport,
}: {
  event: CalendarEvent;
  conflicting: boolean;
  /** 만든 사람을 내가 차단했다. 시간대는 남기고 제목만 가린다 — 겹침 감지가 뜻을 잃지 않게. */
  blocked: boolean;
  /** 없으면 눌리지 않는다 — 갈 곳이 있는 일정에만 준다. */
  onOpenPlan?: () => void;
  /** 그룹 일정만. 길게 눌러 신고한다 — 카드의 짧은 누름은 이미 정하기로 가는 데 쓰인다. */
  onReport?: () => void;
}) {
  const fromDecision = event.source === 'decision';
  const title = maskedTitle(event.title, blocked, '일정');

  return (
    <Pressable
      onPress={onOpenPlan}
      onLongPress={onReport}
      disabled={!onOpenPlan && !onReport}
      accessibilityRole={onOpenPlan ? 'button' : undefined}
      accessibilityLabel={onOpenPlan ? `${title} 정하기 보기` : undefined}
      accessibilityHint={onReport ? '길게 누르면 신고할 수 있어요' : undefined}
      className={`flex-row gap-3.5 rounded-2xl border bg-surface p-4 ${
        conflicting ? 'border-brand-200' : 'border-surface-border'
      } ${onOpenPlan ? 'active:bg-surface-sunken' : ''}`}
    >
      {/* 왼쪽 색 막대는 "어디서 온 일정인가" 를 나타낸다 (확정 / 개인·직접 등록). */}
      <View
        className={`w-[3px] rounded-sm ${fromDecision ? 'bg-accent-500' : 'bg-ink-subtle'}`}
      />

      <View className="flex-1 gap-1">
        <Text
          className={`text-[13px] ${
            conflicting ? 'font-semibold text-brand-800' : 'text-ink-muted'
          }`}
        >
          {formatEventWhen(event.starts_at, event.ends_at, event.source)}
        </Text>

        <Text
          className={`text-base font-bold ${blocked ? 'text-ink-muted' : 'text-ink'}`}
          numberOfLines={2}
        >
          {title}
        </Text>

        {event.location_name && !blocked ? (
          <Text className="text-[13px] text-ink-muted" numberOfLines={1}>
            {event.location_name}
          </Text>
        ) : null}
      </View>

      <View className="items-end gap-1.5">
        {fromDecision ? (
          // 「투표로」가 아니다 — 확정 경로 셋 중 둘(싫어요 최소 자동확정 · 방장의 동점
          // 선택)은 투표가 아니고, events.source 는 그 구분을 갖고 있지 않다.
          <Badge label="정하기로 확정" tone="accent" />
        ) : event.group_id === null ? (
          <Badge label="개인" tone="neutral" />
        ) : null}

        {/* 어떤 카드가 눌리는지 알려 주는 유일한 표시. */}
        {onOpenPlan ? <Ionicons name="chevron-forward" size={16} color="#898F9A" /> : null}
      </View>
    </Pressable>
  );
}

/**
 * 날짜별로 묶는다. 그리드의 점과 아래 리스트가 같은 키를 본다.
 *
 * 여러 날에 걸친 일정은 시작일에만 들어간다 — 걸친 날 전부에 넣으려면
 * 날짜를 펼치는 로직이 따로 필요하고, 이 앱의 일정은 대개 같은 날 안에서 끝난다.
 */
function groupByDayKey(events: CalendarEvent[]): Map<string, CalendarEvent[]> {
  const byDay = new Map<string, CalendarEvent[]>();

  for (const event of events) {
    const key = dayKey(toDate(event.starts_at));
    const bucket = byDay.get(key);
    if (bucket) bucket.push(event);
    else byDay.set(key, [event]);
  }

  return byDay;
}

/**
 * 겹치는 일정 찾기. 목록이 시작 시각순이라 한 번만 훑으면 된다.
 * (다음 일정의 시작이 앞선 일정들의 최대 종료보다 이르면 겹친 것)
 */
function findOverlaps(events: CalendarEvent[]): Set<string> {
  const overlapping = new Set<string>();
  const starts = events.map((event) => toDate(event.starts_at).getTime());
  const ends = events.map((event) => toDate(event.ends_at).getTime());

  for (let i = 0; i < events.length; i += 1) {
    for (let j = i + 1; j < events.length; j += 1) {
      // 시작 시각순이라 뒤 일정이 앞 일정이 끝난 뒤에 시작하면 그 뒤는 볼 것도 없다.
      if (starts[j] >= ends[i]) break;
      overlapping.add(events[i].id);
      overlapping.add(events[j].id);
    }
  }

  return overlapping;
}

/**
 * ?date=YYYY-MM-DD 를 Date 로. 형식이 아니거나 없으면 null 이고, 그때는 오늘로 연다.
 * MonthGrid 의 dayKey 와 같은 형식이다.
 */
function parseDayParam(value: string | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
