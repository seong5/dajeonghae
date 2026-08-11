import { supabase } from '@/lib/supabase';

// ============================================================
// 카카오 로컬 키워드 검색.
//
// REST API 키는 앱에 없습니다. Edge Function(kakao-search)이 대신 호출합니다.
// 응답은 options 테이블 컬럼명과 똑같아서 그대로 후보로 등록할 수 있습니다.
// ============================================================

export interface PlaceResult {
  kakao_place_id: string;
  place_name: string;
  address: string | null;
  road_address: string | null;
  category_name: string | null;
  place_url: string | null;
  phone: string | null;
  lat: number | null;
  lng: number | null;
  /** 중심 좌표를 넘긴 경우에만 채워진다 (m) */
  distance: number | null;
}

export interface SearchPlacesOptions {
  /** 내 위치 근처를 우선 보고 싶을 때 */
  lat?: number;
  lng?: number;
  radius?: number;
  page?: number;
  size?: number;
  /** 음식점 FD6, 카페 CE7 — 비워 두면 전체 */
  categoryGroupCode?: string;
}

export interface SearchPlacesResult {
  places: PlaceResult[];
  isEnd: boolean;
  totalCount: number;
}

/** Edge Function 이 내려주는 한국어 에러 메시지를 그대로 보여 주기 위한 예외. */
export class KakaoSearchError extends Error {}

export async function searchPlaces(
  query: string,
  options: SearchPlacesOptions = {},
): Promise<SearchPlacesResult> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { places: [], isEnd: true, totalCount: 0 };
  }

  const { data, error } = await supabase.functions.invoke<SearchPlacesResult | { error: string }>(
    'kakao-search',
    { body: { query: trimmed, ...options } },
  );

  if (error) {
    // FunctionsHttpError 면 본문에 우리가 만든 한국어 메시지가 들어 있다.
    const message = await readFunctionErrorMessage(error);
    throw new KakaoSearchError(message);
  }

  if (data && 'error' in data) {
    throw new KakaoSearchError(data.error);
  }

  if (!data) {
    throw new KakaoSearchError('장소를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
  }

  return data;
}

async function readFunctionErrorMessage(error: unknown): Promise<string> {
  const fallback = '장소를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';

  // supabase-js 는 HTTP 에러일 때 원본 Response 를 context 에 담아 준다.
  const context = (error as { context?: unknown })?.context;
  if (context instanceof Response) {
    try {
      const body = await context.json();
      if (typeof body?.error === 'string') return body.error;
    } catch {
      return fallback;
    }
  }

  return fallback;
}
