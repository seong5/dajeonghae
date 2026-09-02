import type { Profile } from '@/types/database';

// ============================================================
// 가려진 것을 무엇으로 보여 줄지.
//
// 차단은 **표시 계층**에서만 일어난다(moderationStore 머리말 참고).
// 그래서 "감춘다" 가 아니라 "다른 글자로 바꿔 놓는다" 가 정확한 표현이다 —
// 행은 그대로 있고 투표도 그대로 된다.
// ============================================================

export const BLOCKED_NAME = '차단한 사용자';

/**
 * 차단한 사람의 이름을 가린다.
 *
 * 아바타는 여기서 다루지 않는다 — 호출부가 Avatar 에 uri 를 넘기지 않으면
 * 이니셜 아바타가 나오므로, 이름만 바꾸면 사진까지 자동으로 가려진다.
 */
export function displayNickname(
  profile: Pick<Profile, 'nickname'> | null | undefined,
  blocked: boolean,
): string {
  if (blocked) return BLOCKED_NAME;
  return profile?.nickname ?? '알 수 없음';
}

/** 차단한 사람이 만든 정하기·일정의 제목. 행은 남기고 제목만 바꾼다. */
export function maskedTitle(title: string, blocked: boolean, noun: '정하기' | '일정'): string {
  return blocked ? `가려 둔 ${noun}` : title;
}
