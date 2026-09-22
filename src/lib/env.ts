// ============================================================
// 환경변수 읽기.
//
// 일부러 throw 하지 않습니다. .env 가 없는 상태에서도 앱은 떠야 하고,
// 그 대신 "설정이 필요해요" 안내 화면을 보여 줍니다. (app/_layout.tsx)
//
// EXPO_PUBLIC_ 접두사가 붙은 값만 앱 번들에 들어갑니다.
// 카카오 REST API 키는 여기 있으면 안 됩니다 — Edge Function 시크릿입니다.
// ============================================================

/**
 * Metro 는 process.env.EXPO_PUBLIC_XXX 를 빌드 시점에 문자열로 치환합니다.
 * 그래서 process.env[key] 처럼 동적으로 읽으면 값이 들어오지 않습니다.
 * 반드시 이렇게 통째로 적어야 합니다.
 */
const rawSupabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const rawSupabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const rawAppScheme = process.env.EXPO_PUBLIC_APP_SCHEME;
const rawSentryDsn = process.env.EXPO_PUBLIC_SENTRY_DSN;

/** .env.example 의 자리표시자를 실제 값으로 착각하지 않게 걸러낸다. */
function clean(value: string | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.includes('xxxx') || trimmed.endsWith('...')) return null;
  return trimmed;
}

const supabaseUrl = clean(rawSupabaseUrl);
const supabaseAnonKey = clean(rawSupabaseAnonKey);

export const env = {
  supabaseUrl,
  supabaseAnonKey,
  appScheme: clean(rawAppScheme) ?? 'dajeonghae',
  /** 없으면 오류 추적만 꺼진다. 앱이 못 뜰 이유는 아니라서 isConfigured 에 넣지 않는다. */
  sentryDsn: clean(rawSentryDsn),
  /** Supabase 없이는 아무것도 못 하므로 이 둘만 필수로 본다. */
  isConfigured: Boolean(supabaseUrl && supabaseAnonKey),
} as const;

/** 아직 안 채워진 환경변수 이름들 — 안내 화면에서 그대로 보여 준다. */
export function missingEnvKeys(): string[] {
  const missing: string[] = [];
  if (!supabaseUrl) missing.push('EXPO_PUBLIC_SUPABASE_URL');
  if (!supabaseAnonKey) missing.push('EXPO_PUBLIC_SUPABASE_ANON_KEY');
  return missing;
}
