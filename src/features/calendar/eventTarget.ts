import type { CalendarEvent } from '@/types/database';

/**
 * 이 일정이 어느 정하기에서 나왔는지. 없으면 null.
 *
 * 확정 일정만 갈 곳이 있다 — 직접 등록한 일정은 아직 상세 화면이 없다.
 *
 * 캘린더의 일정 카드와 홈의 「곧 만나요」가 같은 판정을 써야 한다. 두 곳에서 각자
 * 조건을 적으면 언젠가 한쪽만 고쳐진다 (features/group/splitPlans.ts 와 같은 이유).
 *
 * `Pick` 으로 받으므로 `CalendarEvent` 와 홈의 `UpcomingEvent` 가 그대로 들어온다.
 */
export function planOfEvent(
  event: Pick<CalendarEvent, 'source' | 'plan_id' | 'group_id'>,
): { groupId: string; planId: string } | null {
  if (event.source !== 'decision' || !event.plan_id || !event.group_id) return null;
  return { groupId: event.group_id, planId: event.plan_id };
}
