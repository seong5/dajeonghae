import {
  addDays,
  addHours,
  addMinutes,
  setHours,
  startOfDay,
  subDays,
  subHours,
  subMinutes,
} from 'date-fns';

import type { GroupQuota, GroupSummary, MemberWithProfile } from '@/stores/groupStore';
import type { NotificationItem } from '@/stores/notificationStore';
import type { PlanDetail, PlanOptionWithStats, PlanSummary } from '@/stores/planStore';
import type { CalendarEvent, DecisionPlan, PlanKind, PlanStatus } from '@/types/database';

// ============================================================
// 개발용 목업 데이터.
//
// 왜 DB 시드가 아니라 목업인가:
//   pg_cron 잡이 마감 지난 플랜을 자동 확정하기 때문에, SQL 로 "20분 뒤 마감" 을
//   심어 두면 20분 뒤에 사라진다. 여기서는 시각을 호출 시점 기준으로 계산하므로
//   언제 열어도 "곧 마감돼요!" 배너가 그대로 재현된다.
//
// 타입은 전부 실제 스키마/스토어에서 가져다 쓴다. 마이그레이션이나 스토어를 고치면
// 이 파일이 tsc 에서 깨지는 것이 정상이고, 그게 이 파일을 목업으로 두는 이유다.
//
// 사람·그룹 이름은 design.md §5 의 목업 규칙을 따른다.
// ============================================================

/** 눈으로 봐도 가짜인 걸 알 수 있게 앞자리를 f 로 채운 uuid. */
const id = (n: string) => `ffffffff-0000-4000-8000-${n.padStart(12, '0')}`;

const USER = {
  jimin: id('101'),
  haneul: id('102'),
  junseo: id('103'),
  // 아래 둘은 「동아리 뒤풀이」를 6명으로 만들어 그룹 타일의 `+N` 칸을 보이게 하려고 있다.
  // 얼굴 칸이 넷뿐이라 5명부터 넷째가 +N 으로 바뀐다 (components/ui/AvatarStack).
  yuna: id('104'),
  doyun: id('105'),
} as const;

const GROUP = {
  friday: id('201'), // 금요일 모임 — 내가 방장
  couple: id('202'), // 커플 — 나는 멤버
  club: id('203'), // 동아리 뒤풀이 — 내가 방장
} as const;

const PLAN = {
  open: id('301'),
  closingSoon: id('302'),
  tieOwner: id('303'),
  tieMember: id('304'),
  resolved: id('305'),
  noWinner: id('306'),
  cancelled: id('307'),
  /** 결과 공유 문구를 와이어프레임 16 과 같은 조건(장소 + 날짜 + 4명)으로 보기 위한 것 */
  resolvedPlace: id('308'),

  // ── 그룹 홈의 「정해진 것 / 지난 것들」 분류를 눈으로 보기 위한 것들 ──
  // 전부 GROUP.friday 에 몰아 둔다. 한 화면에서 네 갈래가 다 보여야
  // splitConfirmedByTime 이 제대로 도는지 알 수 있다.
  /** 가장 가까운 약속 — 「정해진 것」 맨 위여야 한다 (뒤에 오는 것보다 늦게 확정됐다) */
  resolvedSoon: id('309'),
  /** 먼 약속 — 먼저 확정됐지만 아래로 가야 한다 */
  resolvedFar: id('310'),
  /** 시간 없는 확정(메뉴만 정함) — 다가올 약속 **뒤**에 남아야 한다 */
  resolvedUndated: id('311'),
  /** 지난 약속 — 「지난 것들」로 내려가야 한다 */
  resolvedPast: id('312'),
  /** 더 지난 약속 — 「지난 것들」이 4개가 되어 펼치기 토글이 뜬다 */
  resolvedPastOlder: id('313'),
  /** 무산 — 지난 확정과 한 섹션에서 섞이는 것을 본다 */
  pastNoWinner: id('314'),

  /**
   * open 인데 마감 시각이 이미 지난 구간.
   *
   * 확정은 매분 도는 pg_cron 이 찍으므로 **실제로 늘 1분쯤 생깁니다.** 머리가
   * 「마감됐어요 / 곧 결과가 나와요」로 넘어가고 투표·후보 올리기가 닫혀야 합니다
   * (`isPastDeadline`). 예전에는 「고르는 중」과 「마감됐어요」를 동시에 말하면서
   * 버튼은 살아 있어, 눌러 보면 서버가 막았습니다.
   */
  awaitingResult: id('315'),
} as const;

export interface Fixtures {
  groups: GroupSummary[];
  quota: GroupQuota;
  membersByGroup: Record<string, MemberWithProfile[]>;
  plansByGroup: Record<string, PlanSummary[]>;
  detailByPlan: Record<string, PlanDetail>;
  events: CalendarEvent[];
  notifications: NotificationItem[];
}

/**
 * 목업 한 벌을 만든다.
 *
 * @param myId 실제 로그인한 사용자의 id. 화면들이 `created_by === myId`,
 *             `role === 'owner'` 로 권한을 판단하므로 진짜 세션 id 를 넣어야
 *             삭제 아이콘·방장 UI 가 제대로 나온다.
 */
export function buildFixtures(myId: string): Fixtures {
  const now = new Date();
  const iso = (date: Date) => date.toISOString();

  // ── 프로필 ────────────────────────────────────────────────
  const me = { id: myId, nickname: '세오', avatar_url: null };
  const jimin = { id: USER.jimin, nickname: '지민', avatar_url: null };
  const haneul = { id: USER.haneul, nickname: '하늘', avatar_url: null };
  const junseo = { id: USER.junseo, nickname: '준서', avatar_url: null };
  const yuna = { id: USER.yuna, nickname: '유나', avatar_url: null };
  const doyun = { id: USER.doyun, nickname: '도윤', avatar_url: null };

  const member = (
    profile: typeof me,
    role: MemberWithProfile['role'],
    daysAgo: number,
  ): MemberWithProfile => ({
    user_id: profile.id,
    role,
    joined_at: iso(subDays(now, daysAgo)),
    profile,
  });

  // ── 멤버 ──────────────────────────────────────────────────
  const membersByGroup: Record<string, MemberWithProfile[]> = {
    // 15a(방장) 확인용 — 넘길 대상과 내보낼 대상이 모두 있어야 화면이 산다.
    [GROUP.friday]: [
      member(me, 'owner', 30),
      member(jimin, 'member', 28),
      member(haneul, 'member', 21),
      member(junseo, 'member', 5),
    ],
    // 15b(멤버) 확인용 — 내가 방장이 아닌 그룹.
    [GROUP.couple]: [member(jimin, 'owner', 60), member(me, 'member', 60)],
    // 6명 — 그룹 타일의 `+N` 칸을 목업에서 눈으로 보려고 넷을 넘겨 둔다.
    [GROUP.club]: [
      member(me, 'owner', 90),
      member(haneul, 'member', 88),
      member(jimin, 'member', 80),
      member(junseo, 'member', 75),
      member(yuna, 'member', 70),
      member(doyun, 'member', 12),
    ],
  };

  // ── 그룹 ──────────────────────────────────────────────────
  const group = (
    groupId: string,
    name: string,
    description: string | null,
    inviteCode: string,
    role: GroupSummary['role'],
  ): GroupSummary => ({
    id: groupId,
    name,
    description,
    invite_code: inviteCode,
    // 목업에서는 늘 이니셜 모습이다 — 사진이 붙은 모습은 실제 업로드로만 확인한다.
    image_url: null,
    plan: 'free',
    created_by: role === 'owner' ? myId : USER.jimin,
    created_at: iso(subDays(now, 30)),
    updated_at: iso(subDays(now, 2)),
    role,
    // 인원도 얼굴도 멤버 목록에서 뽑는다 — 두 곳에 적어 두면 언젠가 어긋난다.
    memberCount: membersByGroup[groupId]?.length ?? null,
    faces:
      membersByGroup[groupId]?.map(({ user_id, profile }) => ({ user_id, profile })) ?? null,
  });

  const groups: GroupSummary[] = [
    group(GROUP.friday, '금요일 모임', '퇴근하고 뭐라도 하자', 'K7M2QP', 'owner'),
    group(GROUP.couple, '커플', null, 'H4NDU2', 'member'),
    group(GROUP.club, '동아리 뒤풀이', '한 달에 한 번은 봅시다', 'RQ83VT', 'owner'),
  ];

  // ── 정하기(플랜) ──────────────────────────────────────────
  const plan = (
    planId: string,
    groupId: string,
    title: string,
    status: PlanStatus,
    closesAt: Date,
    extra: Partial<DecisionPlan> = {},
  ): DecisionPlan => ({
    id: planId,
    group_id: groupId,
    title,
    kind: 'menu' as PlanKind,
    resolution_rule: 'plurality',
    status,
    closes_at: iso(closesAt),
    meet_at: null,
    duration_minutes: 120,
    confirmed_option_id: null,
    resolved_at: null,
    created_by: myId,
    cancelled_by: null,
    cancelled_at: null,
    cancelled_from: null,
    created_at: iso(subDays(now, 1)),
    updated_at: iso(subDays(now, 1)),
    ...extra,
  });

  const plans: DecisionPlan[] = [
    // ① open 기본 — 배너 "2시간 12분 남았어요"
    plan(PLAN.open, GROUP.friday, '저녁 뭐 먹지', 'open', addMinutes(now, 132), {
      kind: 'menu',
    }),
    // ② open 마감 임박 — isClosingSoon() 기준이 30분이라 28분으로 둔다
    plan(PLAN.closingSoon, GROUP.friday, '어디서 볼까', 'open', addMinutes(now, 28), {
      kind: 'place',
    }),
    // ③ tie · 내가 방장 → 라디오 선택 UI + 하단 "이걸로 정할게요"
    plan(PLAN.tieOwner, GROUP.club, '금요일 어디로', 'tie', subMinutes(now, 40), {
      kind: 'place',
    }),
    // ④ tie · 나는 멤버 → "방장님이 고르는 중이에요"
    plan(PLAN.tieMember, GROUP.couple, '주말에 뭐 할까', 'tie', subMinutes(now, 90), {
      kind: 'activity',
      created_by: USER.jimin,
    }),
    // ⑤ resolved — 확정 카드가 맨 위로. meet_at 이 있어야 결과 공유 문구에 날짜가 붙는다.
    plan(PLAN.resolved, GROUP.couple, '점심 뭐 먹지', 'resolved', subDays(now, 1), {
      confirmed_option_id: id('405'),
      resolved_at: iso(subDays(now, 1)),
      meet_at: iso(setHours(startOfDay(addDays(now, 2)), 12)),
      created_by: USER.jimin,
    }),
    // ⑥ no_winner — 후보가 0개라 "후보가 하나도 없이 마감됐어요"
    plan(PLAN.noWinner, GROUP.club, '7월 번개', 'no_winner', subDays(now, 7), {
      resolved_at: iso(subDays(now, 7)),
    }),
    // ⑦ cancelled — 리스트 전체 흐리게. 남이 취소한 경우라 머리에
    //    "준서님이 …에 취소했어요" 가 뜬다. closes_at 이 이미 지났으므로
    //    「다시 열기」의 마감 다시 정하기 갈래도 이 하나로 확인된다.
    plan(PLAN.cancelled, GROUP.friday, '지난주 회식', 'cancelled', subDays(now, 3), {
      cancelled_by: USER.junseo,
      cancelled_at: iso(subDays(now, 3)),
      cancelled_from: 'open',
    }),
    // ⑧ resolved (장소 + 만날 시각). 4명짜리 그룹이라 결과 공유 문구가
    //    와이어프레임 16 의 "4명이 정했어요" 와 같은 조건이 된다.
    plan(PLAN.resolvedPlace, GROUP.friday, '지난달 모임 장소', 'resolved', subDays(now, 5), {
      kind: 'place',
      confirmed_option_id: id('451'),
      resolved_at: iso(subDays(now, 5)),
      meet_at: iso(setHours(startOfDay(addDays(now, 2)), 19)),
    }),

    // ── ⑨~⑭ 그룹 홈 분류 확인용 (전부 GROUP.friday) ─────────
    //
    // ⑨ 는 ⑩ 보다 **나중에** 확정됐는데 약속은 더 가깝다. fetchPlans 가 주는
    //    closes_at 내림차순을 그대로 쓰면 ⑩ 이 위로 오므로, 이 둘이 「다가오는 순」
    //    정렬이 실제로 도는지 가르는 짝이다.
    plan(PLAN.resolvedSoon, GROUP.friday, '내일 저녁', 'resolved', subDays(now, 1), {
      kind: 'place',
      confirmed_option_id: id('461'),
      resolved_at: iso(subDays(now, 1)),
      meet_at: iso(setHours(startOfDay(addDays(now, 1)), 19)),
    }),
    plan(PLAN.resolvedFar, GROUP.friday, '제주도 여행', 'resolved', subDays(now, 9), {
      kind: 'place',
      confirmed_option_id: id('462'),
      resolved_at: iso(subDays(now, 9)),
      meet_at: iso(setHours(startOfDay(addDays(now, 23)), 9)),
    }),
    // ⑪ meet_at 도 후보 starts_at 도 없다 — 서버가 events 행을 안 만드는 그 경우다.
    //    「정해진 것」에서 사라지면 볼 길이 없어지므로 남아 있어야 한다.
    plan(PLAN.resolvedUndated, GROUP.friday, '간식 뭐 시킬까', 'resolved', subDays(now, 2), {
      kind: 'menu',
      confirmed_option_id: id('463'),
      resolved_at: iso(subDays(now, 2)),
    }),
    plan(PLAN.resolvedPast, GROUP.friday, '지난 화요일 점심', 'resolved', subDays(now, 6), {
      kind: 'place',
      confirmed_option_id: id('464'),
      resolved_at: iso(subDays(now, 6)),
      meet_at: iso(setHours(startOfDay(subDays(now, 4)), 12)),
    }),
    plan(PLAN.resolvedPastOlder, GROUP.friday, '지난달 브런치', 'resolved', subDays(now, 14), {
      kind: 'place',
      confirmed_option_id: id('465'),
      resolved_at: iso(subDays(now, 14)),
      meet_at: iso(setHours(startOfDay(subDays(now, 12)), 11)),
    }),
    // ⑭ 후보 없이 마감 — detailByPlan 항목도 두지 않는다(실제와 같다)
    plan(PLAN.pastNoWinner, GROUP.friday, '지난달 번개', 'no_winner', subDays(now, 20), {
      resolved_at: iso(subDays(now, 20)),
    }),
    // ⑮ open 인데 마감이 지났다 — cron 이 확정을 찍기 전의 1분쯤. 아래
    //    detailByPlan 이 plans[14] 로 집으므로 **맨 끝에 있어야 한다.**
    plan(PLAN.awaitingResult, GROUP.friday, '오늘 점심', 'open', subMinutes(now, 2), {
      kind: 'menu',
    }),
  ];


  // ── 후보 ──────────────────────────────────────────────────
  const option = (
    optionId: string,
    planId: string,
    title: string,
    stats: { likes: number; dislikes: number; myVote: PlanOptionWithStats['myVote'] },
    creator: typeof me,
    place?: {
      place_name: string;
      road_address: string;
      category_name: string;
      /** 확정 카드의 "지도로 보기"·"전화" 를 목업만으로 확인하려면 이 둘이 있어야 한다. */
      place_url?: string;
      phone?: string;
    },
  ): PlanOptionWithStats => ({
    id: optionId,
    plan_id: planId,
    title,
    memo: null,
    kakao_place_id: place ? optionId : null,
    place_name: place?.place_name ?? null,
    address: null,
    road_address: place?.road_address ?? null,
    category_name: place?.category_name ?? null,
    place_url: place?.place_url ?? null,
    phone: place?.phone ?? null,
    lat: null,
    lng: null,
    starts_at: null,
    ends_at: null,
    created_by: creator.id,
    created_at: iso(subDays(now, 1)),
    // 목업은 화면 확인용이라 박제 여부를 흉내 낼 필요가 없다. 아래 likes/dislikes 를
    // 그대로 쓰므로 null(=진행 중) 로 둔다. 실제로는 option_vote_counts 가 골라 준다.
    final_likes: null,
    final_dislikes: null,
    likes: stats.likes,
    dislikes: stats.dislikes,
    score: stats.likes - stats.dislikes,
    creator: { nickname: creator.nickname, avatar_url: creator.avatar_url },
    myVote: stats.myVote,
  });

  const detailByPlan: Record<string, PlanDetail> = {
    [PLAN.open]: {
      plan: plans[0],
      options: [
        // 내가 올린 후보 — 삭제 아이콘이 보여야 한다(RLS 상 등록자만 삭제 가능)
        option(id('401'), PLAN.open, '연남 서서갈비', { likes: 3, dislikes: 0, myVote: 1 }, me, {
          place_name: '연남 서서갈비',
          road_address: '마포구 연남로 32',
          category_name: '음식점 > 한식 > 육류,고기',
        }),
        option(id('402'), PLAN.open, '연남 소곱창', { likes: 2, dislikes: 1, myVote: null }, jimin, {
          place_name: '연남 소곱창',
          road_address: '마포구 성미산로 161',
          category_name: '음식점 > 한식 > 곱창',
        }),
        option(id('403'), PLAN.open, '망원 파스타', { likes: 1, dislikes: 2, myVote: -1 }, haneul),
      ],
    },
    [PLAN.closingSoon]: {
      plan: plans[1],
      options: [
        option(id('411'), PLAN.closingSoon, '홍대입구역 3번 출구', { likes: 2, dislikes: 0, myVote: null }, jimin),
        option(id('412'), PLAN.closingSoon, '합정역 5번 출구', { likes: 1, dislikes: 0, myVote: null }, me),
      ],
    },
    // 마감이 지났는데 아직 open. 투표 버튼이 흐려지고(variant readonly),
    // 하단 「후보 올리기」가 사라지는지 본다. 내가 누른 표(myVote)도 같이 잠겨야 한다.
    [PLAN.awaitingResult]: {
      plan: plans[14],
      options: [
        option(id('471'), PLAN.awaitingResult, '김치찌개', { likes: 2, dislikes: 0, myVote: 1 }, me),
        option(id('472'), PLAN.awaitingResult, '돈까스', { likes: 1, dislikes: 1, myVote: null }, jimin),
      ],
    },
    // 동점 — 점수가 같은 후보가 둘. 방장인 내가 골라야 한다.
    [PLAN.tieOwner]: {
      plan: plans[2],
      options: [
        option(id('421'), PLAN.tieOwner, '신촌', { likes: 2, dislikes: 0, myVote: 1 }, me),
        option(id('422'), PLAN.tieOwner, '연남동', { likes: 2, dislikes: 0, myVote: null }, haneul),
        option(id('423'), PLAN.tieOwner, '홍대', { likes: 1, dislikes: 1, myVote: null }, haneul),
      ],
    },
    [PLAN.tieMember]: {
      plan: plans[3],
      options: [
        option(id('431'), PLAN.tieMember, '한강 산책', { likes: 1, dislikes: 0, myVote: 1 }, me),
        option(id('432'), PLAN.tieMember, '영화 보기', { likes: 1, dislikes: 0, myVote: null }, jimin),
      ],
    },
    [PLAN.resolved]: {
      plan: plans[4],
      options: [
        option(id('405'), PLAN.resolved, '망원 파스타', { likes: 2, dislikes: 0, myVote: 1 }, jimin, {
          place_name: '망원 파스타',
          road_address: '마포구 월드컵로 13길 3',
          category_name: '음식점 > 양식 > 이탈리안',
          place_url: 'https://place.map.kakao.com/1',
          phone: '02-333-1234',
        }),
        option(id('406'), PLAN.resolved, '연남 브런치', { likes: 0, dislikes: 1, myVote: null }, me),
      ],
    },
    [PLAN.resolvedPlace]: {
      plan: plans[7],
      options: [
        option(id('451'), PLAN.resolvedPlace, '연남 서서갈비', { likes: 3, dislikes: 0, myVote: 1 }, me, {
          place_name: '연남 서서갈비',
          road_address: '마포구 연남로 32',
          category_name: '음식점 > 한식 > 육류,고기',
          // 전화번호는 일부러 비워 둔다 — 버튼이 하나만 뜨는 경우도 눈으로 봐야 한다.
          place_url: 'https://place.map.kakao.com/2',
        }),
        option(id('452'), PLAN.resolvedPlace, '합정 곱창', { likes: 1, dislikes: 1, myVote: null }, junseo),
      ],
    },
    // ── 그룹 홈 분류 확인용. 이긴 후보 하나씩만 둔다 —
    //    PlanSummary.confirmed 가 실제 조인과 같은 모양으로 채워지기만 하면 된다.
    [PLAN.resolvedSoon]: {
      plan: plans[8],
      options: [
        option(id('461'), PLAN.resolvedSoon, '연남 국밥집', { likes: 3, dislikes: 0, myVote: 1 }, me, {
          place_name: '연남 국밥집',
          road_address: '마포구 동교로 245',
          category_name: '음식점 > 한식 > 국밥',
        }),
      ],
    },
    [PLAN.resolvedFar]: {
      plan: plans[9],
      options: [
        option(id('462'), PLAN.resolvedFar, '제주 애월', { likes: 4, dislikes: 0, myVote: 1 }, jimin, {
          place_name: '제주 애월 게스트하우스',
          road_address: '제주시 애월읍 애월로 1',
          category_name: '여행 > 숙박 > 게스트하우스',
        }),
      ],
    },
    // 장소 정보가 없는 확정 — 카드에 주소 줄이 없고 제목만 서는 모양을 함께 본다.
    [PLAN.resolvedUndated]: {
      plan: plans[10],
      options: [
        option(id('463'), PLAN.resolvedUndated, '떡볶이', { likes: 2, dislikes: 1, myVote: 1 }, haneul),
      ],
    },
    [PLAN.resolvedPast]: {
      plan: plans[11],
      options: [
        option(id('464'), PLAN.resolvedPast, '합정 초밥', { likes: 2, dislikes: 0, myVote: 1 }, junseo, {
          place_name: '합정 초밥',
          road_address: '마포구 양화로 45',
          category_name: '음식점 > 일식 > 초밥',
        }),
      ],
    },
    [PLAN.resolvedPastOlder]: {
      plan: plans[12],
      options: [
        option(id('465'), PLAN.resolvedPastOlder, '연희동 브런치', { likes: 3, dislikes: 0, myVote: null }, jimin, {
          place_name: '연희동 브런치',
          road_address: '서대문구 연희로 11길 4',
          category_name: '음식점 > 양식 > 브런치',
        }),
      ],
    },

    // 후보가 아예 없이 마감된 경우 — 배너 보조문이 "후보가 하나도 없이 마감됐어요"
    [PLAN.noWinner]: { plan: plans[5], options: [] },
    [PLAN.cancelled]: {
      plan: plans[6],
      options: [
        option(id('441'), PLAN.cancelled, '을지로 노가리', { likes: 1, dislikes: 0, myVote: null }, junseo),
      ],
    },
  };

  // ── 캘린더 일정 ───────────────────────────────────────────
  // 겹침 배너를 보려면 같은 날 겹치는 일정이 둘 있어야 한다(모레 14–16 / 15–17).
  const at = (days: number, hour: number) => setHours(startOfDay(addDays(now, days)), hour);

  // planId 는 인자로 받는다. source 에서 파생하면 그룹과 짝이 안 맞는 것을 못 잡는데,
  // 홈·캘린더가 이 값으로 /group/{group_id}/plan/{plan_id} 를 만들기 때문에
  // 어긋나면 남의 그룹 안에서 남의 플랜을 여는 화면이 나온다.
  const event = (
    eventId: string,
    title: string,
    startsAt: Date,
    hours: number,
    source: CalendarEvent['source'],
    groupId: string | null,
    locationName: string | null = null,
    planId: string | null = null,
  ): CalendarEvent => ({
    id: eventId,
    group_id: groupId,
    owner_id: myId,
    title,
    memo: null,
    location_name: locationName,
    address: null,
    lat: null,
    lng: null,
    starts_at: iso(startsAt),
    ends_at: iso(addHours(startsAt, hours)),
    all_day: false,
    source,
    plan_id: planId,
    created_at: iso(subDays(now, 2)),
    updated_at: iso(subDays(now, 2)),
  });

  // detailByPlan 이 만들어진 뒤에 묶는다 — 확정된 후보를 거기서 찾아 붙여야 하고,
  // 그래야 실제 fetchPlans 가 조인해 오는 모양(PlanSummary.confirmed)과 같아진다.
  const plansByGroup: Record<string, PlanSummary[]> = {};
  for (const item of plans) {
    const winner = item.confirmed_option_id
      ? detailByPlan[item.id]?.options.find((option) => option.id === item.confirmed_option_id)
      : undefined;

    // 실제 fetchPlans 와 같은 규칙 — 아직 안 끝난 정하기에만 진행 상황이 붙는다.
    const options = detailByPlan[item.id]?.options ?? [];
    const openish = item.status === 'open' || item.status === 'tie';

    (plansByGroup[item.group_id] ??= []).push({
      ...item,
      confirmed: winner
        ? {
            title: winner.title,
            place_name: winner.place_name,
            road_address: winner.road_address,
            address: winner.address,
            starts_at: winner.starts_at,
          }
        : null,
      progress: openish
        ? {
            option_count: options.length,
            // 목업에는 누가 눌렀는지가 없다. 좋아요 최대치를 참여자 수로 본다 —
            // 막대가 그럴듯한 비율로 차는지 보는 게 목적이라 이걸로 충분하다.
            voter_count: Math.min(
              options.reduce((most, option) => Math.max(most, option.likes), 0),
              membersByGroup[item.group_id]?.length ?? 0,
            ),
            member_count: membersByGroup[item.group_id]?.length ?? 0,
            i_voted: options.some((option) => option.myVote !== null),
          }
        : null,
    });
  }

  // 캘린더 화면의 겹침 감지가 "시작 시각순" 을 전제로 하므로 정렬해서 넣는다.
  const events: CalendarEvent[] = [
    // 확정 일정은 group_id 와 plan_id 가 같은 그룹이어야 한다 — 홈·캘린더가 둘을 합쳐
    // 경로를 만든다. 501 은 금요일 모임의 resolvedPlace, 502 는 커플의 resolved 짝이다.
    event(id('501'), '연남 서서갈비', at(1, 19), 2, 'decision', GROUP.friday, '마포구 연남로 32', PLAN.resolvedPlace),
    event(id('502'), '점심 약속', at(2, 14), 2, 'decision', GROUP.couple, '합정', PLAN.resolved),
    event(id('503'), '치과', at(2, 15), 2, 'manual', null),
    event(id('504'), '본가 방문', at(9, 11), 2, 'manual', null),
  ];

  // ── 알림함 ────────────────────────────────────────────────
  // title/body 와 data.outcome 은 resolution.sql 의 실제 적재 형태를 그대로 옮긴 것.
  // outcome 을 대충 채우면 알림함 아이콘·색이 실제와 달라진다.
  const notifications: NotificationItem[] = [
    {
      id: 5,
      kind: 'new_option',
      outcome: null,
      title: '저녁 뭐 먹지',
      body: '지민님이 "연남 소곱창"을(를) 후보로 올렸어요',
      planId: PLAN.open,
      groupId: GROUP.friday,
      groupName: '금요일 모임',
      createdAt: iso(subMinutes(now, 2)),
      readAt: null,
    },
    {
      id: 4,
      kind: 'closing_soon',
      outcome: null,
      title: '곧 마감돼요 ⏰',
      body: '"어디서 볼까" 투표가 곧 마감돼요. 아직 안 골랐다면 지금!',
      planId: PLAN.closingSoon,
      groupId: GROUP.friday,
      groupName: '금요일 모임',
      createdAt: iso(subMinutes(now, 32)),
      readAt: null,
    },
    {
      id: 3,
      kind: 'resolved',
      outcome: 'resolved',
      title: '다 정해졌어요 🎉',
      body: '"점심 뭐 먹지" → 망원 파스타 로 정해졌어요!',
      planId: PLAN.resolved,
      groupId: GROUP.couple,
      groupName: '커플',
      createdAt: iso(subDays(now, 1)),
      readAt: iso(subHours(now, 20)),
    },
    {
      id: 2,
      kind: 'tie',
      outcome: 'tie',
      title: '동점이에요 ⚖️',
      body: '"금요일 어디로" 에서 2개 후보가 동점이에요. 방장님이 골라주세요!',
      planId: PLAN.tieOwner,
      groupId: GROUP.club,
      groupName: '동아리 뒤풀이',
      createdAt: iso(subDays(now, 2)),
      readAt: iso(subDays(now, 2)),
    },
    {
      id: 1,
      kind: 'resolved',
      outcome: 'no_winner',
      title: '아직 못 정했어요 🤔',
      body: '"7월 번개" 투표가 마감됐는데 고를 후보가 없었어요.',
      planId: PLAN.noWinner,
      groupId: GROUP.club,
      groupName: '동아리 뒤풀이',
      createdAt: iso(subDays(now, 7)),
      readAt: iso(subDays(now, 7)),
    },
  ];

  // 목업에서 내가 방장인 그룹이 둘이라 2 로 둔다.
  const quota: GroupQuota = { used: 2, allowed: 3 };

  return { groups, quota, membersByGroup, plansByGroup, detailByPlan, events, notifications };
}

// ============================================================
// 목업 모드 스위치.
//
// 화면들이 useFocusEffect 로 매번 재조회하기 때문에, 상태만 주입해 두면
// 화면을 옮기는 순간 서버 응답(=빈 배열)으로 덮어써진다. 그래서 각 스토어의
// 조회 함수 첫 줄에서 이 값을 보고 "서버를 읽지 않고 목업을 세팅" 하도록 한다.
//
// 조회 경로만 막는다. 쓰기(투표·후보 등록·그룹 수정)는 그대로 서버로 나가고,
// 목업 id 는 DB 에 없으므로 실패한다 — 목업 모드는 레이아웃 확인용이지
// 동작 확인용이 아니다. 동작은 실데이터로 봐야 한다.
// ============================================================

interface FixtureMode {
  enabled: boolean;
  data: Fixtures | null;
}

export const fixtureMode: FixtureMode = { enabled: false, data: null };

export function enableFixtures(myId: string): void {
  if (!__DEV__) return;
  fixtureMode.data = buildFixtures(myId);
  fixtureMode.enabled = true;
}

export function disableFixtures(): void {
  fixtureMode.enabled = false;
  fixtureMode.data = null;
}

/** 조회 함수에서 쓰는 가드. 목업 모드가 아니면 null 을 준다. */
export function activeFixtures(): Fixtures | null {
  return __DEV__ && fixtureMode.enabled ? fixtureMode.data : null;
}
