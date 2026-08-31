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

/**
 * 카카오·다음 도메인만 통과시킨다.
 *
 * place_url 은 카카오 검색 결과로 채워지지만 `options` 컬럼일 뿐이라, RLS 도 CHECK 도
 * 값을 보지 않는다. 같은 모임 멤버가 API 로 직접 후보를 넣으면 아무 주소나 심을 수 있고,
 * 그게 확정되면 다른 멤버 화면에 「길찾기」가 떠서 **앱 색을 두른 인앱 브라우저**로
 * 열린다. 사용자는 "다정해가 지도를 열어 준 것" 으로 믿기 때문에 피싱에 유리하다.
 *
 * http 도 허용한다 — 카카오가 실제로 주는 값이 `http://place.map.kakao.com/…` 이다.
 * (여는 쪽에서 https 로 올린다. 아래 참고)
 */
const KAKAO_PLACE_HOST = /^https?:\/\/([a-z0-9-]+\.)*(kakao\.com|daum\.net)(\/|$)/i;

/**
 * 확정된 장소로 가는 길을 열 주소.
 *
 * 지도 SDK 는 쓰지 않는다 — 네이티브 모듈이라 Expo Go 가 깨진다. 카카오맵의 링크 규격은
 * 브라우저로 열어도 앱으로 넘어갈지 물어보므로 WebBrowser 로 열면 된다.
 *
 * 좌표가 있으면 목적지로 바로 길찾기를 띄우고, 없으면 장소 페이지(place_url)를 연다.
 * 직접 입력한 후보나 시간·메뉴 후보는 둘 다 없어서 null 이 나온다 — 호출하는 쪽에서
 * 버튼 자체를 안 그린다.
 *
 * 정상 경로로는 「place_url 은 있는데 좌표가 없는」 후보가 나오지 않는다 — 카카오 검색은
 * 좌표를 항상 같이 주고, 직접 입력 후보에는 place_url 이 없다. 그 조합은 손으로 넣은
 * 것이므로 도메인을 확인하고, 아니면 null 을 돌려 버튼을 지운다.
 */
export function kakaoDirectionsUrl(place: {
  title: string;
  place_name: string | null;
  place_url: string | null;
  lat: number | null;
  lng: number | null;
}): string | null {
  if (place.lat !== null && place.lng !== null) {
    // 이름에 쉼표가 있으면 좌표 자리가 밀린다. 링크 규격이 쉼표로 칸을 나누기 때문이다.
    const name = (place.place_name ?? place.title).replace(/,/g, ' ');
    return `https://map.kakao.com/link/to/${encodeURIComponent(name)},${place.lat},${place.lng}`;
  }
  const url = place.place_url;
  if (!url || !KAKAO_PLACE_HOST.test(url)) return null;

  // 카카오가 http 로 주지만 같은 주소를 https 로도 서빙하고, http 는 308 로 그리로
  // 넘긴다. 어차피 갈 곳이면 평문 구간 없이 바로 간다.
  return url.replace(/^http:\/\//i, 'https://');
}
