// Edge Function 공통 응답 헬퍼.
// 앱(네이티브)에서는 CORS 가 필요 없지만, 웹 빌드와 로컬 디버깅을 위해 열어 둔다.

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

/** OPTIONS 프리플라이트면 응답을, 아니면 null 을 돌려준다. */
export function handlePreflight(req: Request): Response | null {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  return null;
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

/** 사용자에게 그대로 보여줄 수 있는 한국어 메시지로 에러를 돌려준다. */
export function errorResponse(message: string, status = 400): Response {
  return jsonResponse({ error: message }, status);
}
