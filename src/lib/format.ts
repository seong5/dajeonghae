import {
  differenceInCalendarDays,
  differenceInMinutes,
  format,
  isSameDay,
  isToday,
  isTomorrow,
} from 'date-fns';
import { ko } from 'date-fns/locale';

// 화면에 보이는 날짜/시간 문구를 한곳에 모아 둡니다. 전부 한국어, 다정한 말투.

export function toDate(value: string | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

/** 8월 11일 (월) */
export function formatDay(value: string | Date): string {
  return format(toDate(value), 'M월 d일 (EEE)', { locale: ko });
}

/** 오후 7:30 */
export function formatTime(value: string | Date): string {
  return format(toDate(value), 'a h:mm', { locale: ko });
}

/** 8월 11일 (월) 오후 7:30 */
export function formatDateTime(value: string | Date): string {
  return `${formatDay(value)} ${formatTime(value)}`;
}

/** 8월 23일 — 요일 없이. 요일을 아랫줄에 따로 세우는 홈의 약속 카드가 쓴다. */
export function formatMonthDay(value: string | Date): string {
  return format(toDate(value), 'M월 d일', { locale: ko });
}

/** 일요일 — 온전한 요일 이름. 한 글자짜리는 formatWeekday. */
export function formatWeekdayLong(value: string | Date): string {
  return format(toDate(value), 'EEEE', { locale: ko });
}

// ── 확정 카드 전용 ───────────────────────────────────────────

/** 8/22 — 확정 카드 머리의 날짜. 숫자만이라 다른 서체를 씌울 수 있다. */
export function formatTicketDate(value: string | Date): string {
  return format(toDate(value), 'M/d');
}

/** 토 — 요일 한 글자. */
export function formatWeekday(value: string | Date): string {
  return format(toDate(value), 'EEEEE', { locale: ko });
}

/** 8월 — 확정 상세의 날짜 칸 첫 줄. */
export function formatMonthLabel(value: string | Date): string {
  return format(toDate(value), 'M월', { locale: ko });
}

/** 19 — 날짜 칸의 큰 숫자. */
export function formatDayNumber(value: string | Date): string {
  return format(toDate(value), 'd');
}

/** 8/18 (화) — 곁다리로 적는 날짜. formatDay 는 "8월 18일 (화)" 라 이 자리엔 길다. */
export function formatShortDay(value: string | Date): string {
  return format(toDate(value), 'M/d (EEEEE)', { locale: ko });
}

/**
 * 오늘 / 내일 / 이틀 뒤 / 5일 뒤 / 3일 지남 — 확정 카드 오른쪽의 작은 꼬리표.
 *
 * formatDDay 의 'D-5' 와 같은 값을 세는 말로 바꾼 것이다. 확정된 약속 카드는
 * 카운트다운이라기보다 "언제쯤인지" 를 알려 주는 자리라 사람 말로 적는다.
 */
export function formatRelativeDay(value: string | Date): string {
  const days = differenceInCalendarDays(toDate(value), new Date());

  if (days === 0) return '오늘';
  if (days === 1) return '내일';
  if (days === 2) return '이틀 뒤';
  if (days > 2) return `${days}일 뒤`;
  return `${-days}일 지남`;
}

/**
 * 오늘이거나 내일인가.
 *
 * 확정 화면이 「공유하기」와 「길찾기」 중 무엇을 앞세울지 가르는 데 쓴다. 두 버튼은
 * 서로 다른 시점의 일이라서다 — 공유는 정해진 직후, 길찾기는 만나러 가는 날.
 *
 * formatRelativeDay 의 문자열을 비교해서 알아내지 않는다. 그러면 문구를 고치는 순간
 * 버튼 색이 조용히 따라 바뀐다.
 */
export function isTodayOrTomorrow(value: string | Date): boolean {
  const days = differenceInCalendarDays(toDate(value), new Date());
  return days === 0 || days === 1;
}

/** 8월 11일 (월) 오후 7:30 ~ 9:30 — 같은 날이면 끝 시각만 짧게 */
export function formatRange(start: string | Date, end: string | Date): string {
  const startDate = toDate(start);
  const endDate = toDate(end);

  if (isSameDay(startDate, endDate)) {
    return `${formatDay(startDate)} ${formatTime(startDate)} ~ ${formatTime(endDate)}`;
  }
  return `${formatDateTime(startDate)} ~ ${formatDateTime(endDate)}`;
}

/**
 * 일정 하나를 언제로 말할지.
 *
 * 확정(source='decision')으로 생긴 일정의 종료 시각은 아무도 정한 적이 없다 —
 * confirm_plan_option 이 meet_at + duration_minutes(늘 120분)로 만든 추정치다.
 * 추정치를 "오후 7시~9시" 라고 단정하지 않고 시작만 말한다.
 * 직접 등록한 일정은 사용자가 종료를 골랐으므로 범위 그대로 보여 준다.
 */
export function formatEventWhen(
  startsAt: string | Date,
  endsAt: string | Date,
  source: string,
): string {
  return source === 'decision' ? formatDateTime(startsAt) : formatRange(startsAt, endsAt);
}

/** 오늘 / 내일 / 8월 11일 (월) */
export function formatDayLabel(value: string | Date): string {
  const date = toDate(value);
  if (isToday(date)) return '오늘';
  if (isTomorrow(date)) return '내일';
  return formatDay(date);
}

/** D-3 / D-DAY / 지남 */
export function formatDDay(value: string | Date): string {
  const days = differenceInCalendarDays(toDate(value), new Date());
  if (days === 0) return 'D-DAY';
  if (days > 0) return `D-${days}`;
  return `${-days}일 지남`;
}

/**
 * 마감까지 남은 시간. 투표 화면 상단에 계속 떠 있는 문구라
 * 초 단위까지 보여 주지 않고 "3시간 20분 남음" 정도로만 말해 준다.
 */
function timeLeftAmount(closesAt: string | Date): string | null {
  const minutes = differenceInMinutes(toDate(closesAt), new Date());

  if (minutes <= 0) return null;
  if (minutes < 60) return `${minutes}분`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    const restMinutes = minutes % 60;
    return restMinutes === 0 ? `${hours}시간` : `${hours}시간 ${restMinutes}분`;
  }

  const days = Math.floor(hours / 24);
  const restHours = hours % 24;
  return restHours === 0 ? `${days}일` : `${days}일 ${restHours}시간`;
}

/** "3시간 20분 남음" — 목록의 꼬리표처럼 짧게 붙일 때. */
export function formatTimeLeft(closesAt: string | Date): string {
  const amount = timeLeftAmount(closesAt);
  return amount === null ? '마감됐어요' : `${amount} 남음`;
}

/** "3시간 20분 남았어요" — 문장으로 읽히는 자리(배너 등)에서. */
export function formatTimeLeftSentence(closesAt: string | Date): string {
  const amount = timeLeftAmount(closesAt);
  return amount === null ? '마감됐어요' : `${amount} 남았어요`;
}

/** 방금 / 32분 전 / 어제 / 3일 전 — 알림함처럼 과거 시각을 짧게 말할 때. */
export function formatRelativePast(value: string | Date): string {
  const date = toDate(value);
  const minutes = differenceInMinutes(new Date(), date);

  if (minutes < 1) return '방금';
  if (minutes < 60) return `${minutes}분 전`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24 && isToday(date)) return `${hours}시간 전`;

  const days = differenceInCalendarDays(new Date(), date);
  if (days <= 1) return '어제';
  if (days < 7) return `${days}일 전`;
  if (days < 14) return '지난주';
  return formatDay(date);
}

/**
 * 홈 인사의 앞부분. 뒤에 ", 다정해요" 가 붙어 한 문장이 된다.
 *
 * 태그라인("언제, 어디서 만날지, 다정해요")의 골격은 그대로 두고 앞부분만
 * 시간대로 바꾼다. 로그인 화면에는 원문이 남아 있어 브랜드 문장은 지켜진다.
 *
 * 경계는 "이상 ~ 미만" 이다 — 11:00 은 점심, 17:00 은 저녁.
 * 기기 로컬 시각을 쓰고 서버는 개입하지 않는다.
 *
 * now 를 인자로 받는 이유: 이 저장소엔 테스트 러너가 없어서, 고정 시각을 넣어
 * 네 구간을 눈으로 훑는 것이 유일한 검증 수단이다.
 */
export function greetingLead(now: Date = new Date()): string {
  const hour = now.getHours();

  if (hour >= 5 && hour < 11) return '오늘 뭐 할지';
  if (hour >= 11 && hour < 17) return '점심 뭐 먹을지';
  if (hour >= 17 && hour < 22) return '저녁 어디서 볼지';
  // 22시 ~ 새벽 5시. 오늘을 정하기엔 늦었으니 내일을 묻는다.
  return '내일 뭐 할지';
}

/** 마감이 30분 이내로 남았는지 — 화면에서 빨갛게 강조할 때 쓴다. */
export function isClosingSoon(closesAt: string | Date): boolean {
  const minutes = differenceInMinutes(toDate(closesAt), new Date());
  return minutes > 0 && minutes <= 30;
}

/**
 * 마감 시각이 이미 지났는지.
 *
 * `isClosingSoon` 의 짝입니다 — 그쪽은 `minutes > 0` 이라 **마감되는 순간 false 로
 * 떨어집니다.** 그래서 이 판정이 없으면 정하기 머리가 「고르는 중」(soon=false 의
 * 평상시 문구)과 「마감됐어요」(남은 시간 문장)를 **동시에** 말합니다.
 *
 * 확정은 매분 도는 pg_cron 이 찍으므로 **마감 시각과 `status` 가 어긋나는 구간이 늘
 * 1분쯤 있습니다.** 그 사이를 화면이 알아보라고 둔 것입니다 — 그때 투표를 눌러도
 * 서버가 막으므로, 화면도 같이 닫아야 눌러 보고 실패하는 일이 없습니다.
 *
 * 경계는 `timeLeftAmount` 와 **같은 식(`minutes <= 0`)** 을 씁니다. 둘이 어긋나면
 * 「마감됐어요」라고 적힌 화면에서 투표가 되는 순간이 생깁니다.
 */
export function isPastDeadline(closesAt: string | Date): boolean {
  return differenceInMinutes(toDate(closesAt), new Date()) <= 0;
}

/** 1.2km / 350m */
export function formatDistance(meters: number | null): string | null {
  if (meters === null || !Number.isFinite(meters)) return null;
  if (meters < 1000) return `${Math.round(meters)}m`;
  return `${(meters / 1000).toFixed(1)}km`;
}
