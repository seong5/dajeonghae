import * as Sentry from '@sentry/react-native';

// ============================================================
// 진단 기록을 한곳으로.
//
// 스토어는 원인(code·message·hint)을 남긴 뒤 사용자용 한국어로 바꿔 던지고, 화면은 그걸
// 잡아 Alert 로 바꾼다. 그래서 처리 안 된 예외가 없고, 릴리스에서는 babel 이 console.warn
// 을 지우므로 **원인이 어디에도 남지 않았다.** 여기서 개발은 지금처럼 콘솔로, 릴리스는
// Sentry 로 보낸다.
//
// 뜻밖의 실패는 이벤트, 예상된 실패(오프라인·취소·시계 어긋남)는 브레드크럼이다.
// 브레드크럼만으로는 부족하다 — 이벤트가 없으면 딸려 갈 곳이 없어 아무도 못 본다.
//
// hint 와 UUID 는 보내지 않는다. babel.config.js 가 기기 로그에서조차 지운 값이라
// 제3자에게 보낼 이유가 없다 (docs/sentry.md 6장 · docs/legal/README.md 연동 규칙).
// ============================================================

type Detail = { code?: string; status?: number; message?: string; hint?: string };

function detailOf(error: unknown): Detail {
  if (error === null || typeof error !== 'object') {
    return error === undefined ? {} : { message: String(error) };
  }
  const { code, status, message, hint } = error as Record<string, unknown>;
  return {
    code: typeof code === 'string' && code ? code : undefined,
    status: typeof status === 'number' ? status : undefined,
    message: typeof message === 'string' ? message : undefined,
    hint: typeof hint === 'string' && hint ? hint : undefined,
  };
}

/** 개발 콘솔에는 예전과 같은 모양으로 — hint 까지 전부. */
function consoleParts(error: unknown): unknown[] {
  if (error === undefined) return [];
  const { code, status, message, hint } = detailOf(error);
  const parts = [status, code, message, hint].filter((part) => part !== undefined);
  return parts.length ? parts : [error];
}

const OFFLINE = /Network request failed|Failed to fetch|network connection was lost|appears to be offline/i;

/**
 * 고칠 게 없는 실패. 이벤트로 올리면 쿼터(에러 5k/월)만 태운다.
 * - PGRST303: supabase.ts 가 한 번 재시도하는 시계 어긋남
 * - ERR_REQUEST_CANCELED: Apple 시트에서 「취소」
 */
function isExpected(error: unknown, { code, message }: Detail): boolean {
  if (code === 'PGRST303' || code === 'ERR_REQUEST_CANCELED') return true;
  if ((error as { name?: unknown } | null)?.name === 'AuthRetryableFetchError') return true;
  return message !== undefined && OFFLINE.test(message);
}

function breadcrumb(context: string, { code, status, message }: Detail) {
  Sentry.addBreadcrumb({ category: 'report', level: 'info', message: context, data: { code, status, message } });
}

/**
 * 원인을 찾아야 하는 실패. `console.warn(한국어, code, message, hint)` 자리에 쓴다.
 * error 없이 부르면 설정 문제처럼 원인이 문구 자체인 경우다.
 */
export function reportError(context: string, error?: unknown): void {
  if (__DEV__) {
    console.warn(context, ...consoleParts(error));
    return;
  }

  const detail = detailOf(error);
  if (isExpected(error, detail)) {
    breadcrumb(context, detail);
    return;
  }

  // 새 Error 로 감싸는 이유: 스택이 호출한 스토어를 가리키고, 이슈 제목이 원인별
  // 한국어 문구가 된다. 원본의 hint 는 여기서 떨어진다.
  Sentry.captureException(new Error(context), {
    tags: { code: detail.code ?? 'none' },
    extra: { status: detail.status, message: detail.message },
    // 같은 자리에서 같은 코드로 난 실패는 한 이슈로 — 루프 하나가 쿼터를 다 쓰지 않게.
    fingerprint: [context, detail.code ?? 'none'],
  });
}

/** 기록만 해 두면 되는 것 — 정리 실패, 재시도 안내. 다음 이벤트의 앞뒤 맥락으로만 쓰인다. */
export function reportNote(context: string, detail?: unknown): void {
  if (__DEV__) {
    console.warn(context, ...consoleParts(detail));
    return;
  }
  breadcrumb(context, detailOf(detail));
}

// ------------------------------------------------------------
// 보내기 직전의 마지막 그물 — Sentry.init 의 beforeSend* / beforeBreadcrumb.
// 위 함수를 거치지 않는 것(내비게이션 경로 /group/<id>, Supabase 요청 URL 의
// ?id=eq.<id>, Postgres 에러 원문)까지 전부 여기를 지난다.
// ------------------------------------------------------------

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

// debug_id 를 가리면 소스맵이 짝을 못 찾아 스택이 번들 오프셋으로만 보인다.
// user 는 SDK 가 넣는 설치 ID 로 Crash Free Users 를 센다 — 우리 식별자가 아니다.
const KEEP = new Set(['debug_meta', 'debug_id', 'event_id', 'trace_id', 'span_id', 'parent_span_id', 'sdk', 'user']);

function scrub(value: unknown, depth: number): unknown {
  if (typeof value === 'string') return value.replace(UUID, '<uuid>');
  if (value === null || typeof value !== 'object' || depth > 12) return value;

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) value[i] = scrub(value[i], depth + 1);
    return value;
  }
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (key === 'hint') delete record[key];
    else if (!KEEP.has(key)) record[key] = scrub(record[key], depth + 1);
  }
  return value;
}

export function scrubEvent<T extends object>(event: T): T {
  return scrub(event, 0) as T;
}

export function scrubBreadcrumb<T extends object>(crumb: T): T {
  return scrub(crumb, 0) as T;
}
