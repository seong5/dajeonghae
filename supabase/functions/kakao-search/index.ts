// ============================================================
// kakao-search — 카카오 로컬 키워드 검색 프록시
//
// REST API 키가 앱 번들에 들어가면 누구나 추출해서 쓸 수 있다.
// 키는 여기(서버)에만 두고, 앱은 이 함수를 호출한다.
//   supabase secrets set KAKAO_REST_API_KEY=...
//
// 응답은 options 테이블 컬럼명 그대로 정규화해서 내보낸다.
// 앱은 고른 결과를 그대로 insert 하면 된다.
// ============================================================

import { createClient } from '@supabase/supabase-js';

import { errorResponse, handlePreflight, jsonResponse } from '../_shared/cors.ts';

const KAKAO_ENDPOINT = 'https://dapi.kakao.com/v2/local/search/keyword.json';

interface SearchBody {
  query?: string;
  /** 중심 좌표 (경도). 있으면 거리순 정렬에 쓰인다. */
  lng?: number;
  /** 중심 좌표 (위도) */
  lat?: number;
  /** 중심 좌표로부터의 반경 (m, 0~20000) */
  radius?: number;
  /** 1~45 */
  page?: number;
  /** 1~15 */
  size?: number;
  /** 음식점 FD6, 카페 CE7 등 */
  categoryGroupCode?: string;
}

interface KakaoDocument {
  id: string;
  place_name: string;
  category_name: string;
  category_group_code: string;
  category_group_name: string;
  phone: string;
  address_name: string;
  road_address_name: string;
  /** 경도 */
  x: string;
  /** 위도 */
  y: string;
  place_url: string;
  distance: string;
}

/** options 테이블에 그대로 넣을 수 있는 모양 */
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
  /** 중심 좌표를 준 경우에만 채워진다 (m) */
  distance: number | null;
}

function toNumber(value: string): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalize(doc: KakaoDocument): PlaceResult {
  return {
    kakao_place_id: doc.id,
    place_name: doc.place_name,
    address: doc.address_name || null,
    road_address: doc.road_address_name || null,
    category_name: doc.category_name || null,
    place_url: doc.place_url || null,
    phone: doc.phone || null,
    lat: toNumber(doc.y),
    lng: toNumber(doc.x),
    distance: doc.distance ? toNumber(doc.distance) : null,
  };
}

/** 값이 유효한 숫자일 때만 검색 파라미터에 넣는다. */
function setIfFinite(params: URLSearchParams, key: string, value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    params.set(key, String(value));
  }
}

Deno.serve(async (req) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  if (req.method !== 'POST') {
    return errorResponse('POST 로 호출해 주세요', 405);
  }

  // 헤더가 있는지 보는 것만으로는 부족하다. 플랫폼의 verify_jwt 는 "서명이 이
  // 프로젝트 것인가" 만 보는데, **anon key 자체가 그 조건을 만족하는 유효한 JWT** 이고
  // 설계상 앱 번들에 들어간다. 번들에서 꺼낸 키 하나로 계정 없이 이 함수를 무한히
  // 부를 수 있었고, 그러면 카카오 일일 쿼터가 소진돼 장소 검색이 전면 장애가 난다
  // (심하면 카카오가 키를 정지한다). CORS 가 '*' 라 브라우저에서도 불린다.
  //
  // 그래서 토큰이 **실제 사용자 세션인지**를 확인한다. anon key 로는 getUser 가
  // 사용자를 돌려주지 않는다.
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return errorResponse('로그인이 필요해요', 401);
  }

  // 두 값은 Edge Function 런타임이 자동으로 넣어 준다. 따로 시크릿을 만들 필요가 없다.
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!supabaseUrl || !anonKey) {
    console.error('SUPABASE_URL / SUPABASE_ANON_KEY 가 없습니다');
    return errorResponse('서버 설정이 올바르지 않아요', 500);
  }

  // 사용량 상한 검사에도 같은 클라이언트를 쓴다. 사용자 토큰이 실려 있어야
  // consume_kakao_search_quota() 안의 auth.uid() 가 이 사람으로 잡힌다.
  const client = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: { user } } = await client.auth.getUser();

  if (!user) {
    return errorResponse('로그인이 필요해요', 401);
  }

  const apiKey = Deno.env.get('KAKAO_REST_API_KEY');
  if (!apiKey) {
    return errorResponse(
      '장소 검색 설정이 아직 안 됐어요. 관리자에게 알려 주세요.',
      502,
    );
  }

  let body: SearchBody;
  try {
    body = await req.json();
  } catch {
    return errorResponse('요청 형식이 올바르지 않아요');
  }

  const query = body.query?.trim();
  if (!query) {
    return errorResponse('검색어를 입력해 주세요');
  }

  // ── 사용량 상한 ────────────────────────────────────────────
  //
  // 카카오 일일 쿼터는 앱 전체가 함께 쓰는 하나의 한도다. 로그인만 하면
  // 무제한이던 상태에서는 한 사람이 그것을 다 태워 **모든 사용자의 장소 검색을
  // 멈출 수 있었다.** 상한값의 근거는 마이그레이션
  // 20260826092740_kakao_search_rate_limit.sql 에 적어 두었다.
  //
  // 빈 검색어 오타로 하루치를 태우지 않도록 검증 뒤에 둔다. 카카오를 부르기
  // 전이라 막힌 요청은 쿼터를 건드리지 않는다.
  //
  // ★ 카운터가 실패하면 통과시킨다(fail open). 반대로 짜면 DB 가 한 번
  //   딸꾹질할 때 장소 검색 전체가 죽는다 — 막으려던 장애를 우리 손으로
  //   만드는 셈이다. 상한은 남용을 늦추는 장치이지 인증이 아니다.
  const { data: withinQuota, error: quotaError } = await client.rpc(
    'consume_kakao_search_quota',
  );

  if (quotaError) {
    console.error('사용량 상한 검사 실패 — 통과시킵니다', quotaError);
  } else if (withinQuota === false) {
    return errorResponse('장소 검색을 너무 많이 했어요. 잠시 후 다시 시도해 주세요.', 429);
  }

  const params = new URLSearchParams({ query });
  // 카카오가 받는 상한: page 1~45, size 1~15
  params.set('page', String(Math.min(Math.max(body.page ?? 1, 1), 45)));
  params.set('size', String(Math.min(Math.max(body.size ?? 15, 1), 15)));

  // 좌표를 주면 가까운 곳부터 보여준다
  if (typeof body.lng === 'number' && typeof body.lat === 'number') {
    setIfFinite(params, 'x', body.lng);
    setIfFinite(params, 'y', body.lat);
    params.set('sort', 'distance');
    if (typeof body.radius === 'number') {
      params.set('radius', String(Math.min(Math.max(Math.round(body.radius), 0), 20000)));
    }
  }

  if (body.categoryGroupCode) {
    params.set('category_group_code', body.categoryGroupCode);
  }

  let kakaoResponse: Response;
  try {
    kakaoResponse = await fetch(`${KAKAO_ENDPOINT}?${params}`, {
      headers: { Authorization: `KakaoAK ${apiKey}` },
    });
  } catch (error) {
    console.error('kakao fetch failed', error);
    return errorResponse('장소를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.', 502);
  }

  if (!kakaoResponse.ok) {
    // 카카오 에러 본문에 키 관련 정보가 담길 수 있으므로 로그로만 남긴다.
    console.error('kakao error', kakaoResponse.status, await kakaoResponse.text());
    const message = kakaoResponse.status === 401 || kakaoResponse.status === 403
      ? '장소 검색 설정이 올바르지 않아요. 관리자에게 알려 주세요.'
      : '장소를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
    return errorResponse(message, 502);
  }

  const data = await kakaoResponse.json() as {
    documents: KakaoDocument[];
    meta: { total_count: number; pageable_count: number; is_end: boolean };
  };

  return jsonResponse({
    places: data.documents.map(normalize),
    isEnd: data.meta.is_end,
    totalCount: data.meta.total_count,
  });
});
