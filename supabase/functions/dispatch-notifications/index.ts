// ============================================================
// dispatch-notifications — notification_queue → Expo Push
//
// pg_cron 이 매분 pg_net 으로 이 함수를 깨운다 (0005 마이그레이션 참고).
// service role 키로만 호출할 수 있다.
//
// 알림은 "새 후보 / 마감 임박 / 최종 확정 / 동점" 네 종류뿐이고,
// 중복 발송은 notification_queue 의 부분 유니크 인덱스가 DB 레벨에서 막는다.
// 여기서는 "보내고 결과를 표시하는 일" 만 한다.
// ============================================================

import { createClient } from '@supabase/supabase-js';
import { errorResponse, handlePreflight, jsonResponse } from '../_shared/cors.ts';

const EXPO_PUSH_ENDPOINT = 'https://exp.host/--/api/v2/push/send';
/** Expo 가 한 번에 받는 최대 메시지 수 */
const EXPO_BATCH_SIZE = 100;
/** 한 번 호출에서 처리할 큐 항목 수 */
const QUEUE_LIMIT = 200;

interface QueueRow {
  id: number;
  user_id: string;
  kind: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
}

interface ExpoTicket {
  status: 'ok' | 'error';
  id?: string;
  message?: string;
  details?: { error?: string };
}

interface ExpoMessage {
  to: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  sound: 'default';
  channelId: string;
}

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

Deno.serve(async (req) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 가 없습니다');
    return errorResponse('서버 설정이 올바르지 않아요', 500);
  }

  // 큐 전체를 읽고 쓰는 함수라 service role 키로만 열어 준다.
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (token !== serviceRoleKey) {
    return errorResponse('권한이 없어요', 401);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: pending, error: queueError } = await supabase
    .from('notification_queue')
    .select('id, user_id, kind, title, body, data')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(QUEUE_LIMIT)
    .returns<QueueRow[]>();

  if (queueError) {
    console.error('큐 조회 실패', queueError);
    return errorResponse('알림 큐를 읽지 못했어요', 500);
  }

  if (!pending || pending.length === 0) {
    return jsonResponse({ processed: 0, sent: 0, failed: 0 });
  }

  const userIds = [...new Set(pending.map((row) => row.user_id))];

  const { data: tokens, error: tokenError } = await supabase
    .from('push_tokens')
    .select('token, user_id')
    .in('user_id', userIds)
    .returns<{ token: string; user_id: string }[]>();

  if (tokenError) {
    console.error('푸시 토큰 조회 실패', tokenError);
    return errorResponse('푸시 토큰을 읽지 못했어요', 500);
  }

  const tokensByUser = new Map<string, string[]>();
  for (const row of tokens ?? []) {
    const list = tokensByUser.get(row.user_id) ?? [];
    list.push(row.token);
    tokensByUser.set(row.user_id, list);
  }

  // 큐 한 줄이 기기 수만큼의 메시지로 펼쳐진다. 결과를 되짚을 수 있게 같이 들고 다닌다.
  const messages: ExpoMessage[] = [];
  const messageOwners: { rowId: number; token: string }[] = [];
  const noTokenRowIds: number[] = [];

  for (const row of pending) {
    const userTokens = tokensByUser.get(row.user_id) ?? [];
    if (userTokens.length === 0) {
      noTokenRowIds.push(row.id);
      continue;
    }
    for (const pushToken of userTokens) {
      messages.push({
        to: pushToken,
        title: row.title,
        body: row.body,
        data: row.data ?? {},
        sound: 'default',
        channelId: 'default',
      });
      messageOwners.push({ rowId: row.id, token: pushToken });
    }
  }

  // 한 줄에 여러 기기가 달릴 수 있다. 하나라도 성공하면 sent.
  const succeeded = new Set<number>();
  const failures = new Map<number, string>();
  const deadTokens = new Set<string>();

  const expoAccessToken = Deno.env.get('EXPO_ACCESS_TOKEN');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Accept-Encoding': 'gzip, deflate',
  };
  if (expoAccessToken) {
    headers.Authorization = `Bearer ${expoAccessToken}`;
  }

  let cursor = 0;
  for (const batch of chunk(messages, EXPO_BATCH_SIZE)) {
    const owners = messageOwners.slice(cursor, cursor + batch.length);
    cursor += batch.length;

    let tickets: ExpoTicket[] = [];
    try {
      const response = await fetch(EXPO_PUSH_ENDPOINT, {
        method: 'POST',
        headers,
        body: JSON.stringify(batch),
      });

      if (!response.ok) {
        const text = await response.text();
        console.error('Expo push 실패', response.status, text);
        for (const owner of owners) {
          if (!succeeded.has(owner.rowId)) {
            failures.set(owner.rowId, `Expo ${response.status}`);
          }
        }
        continue;
      }

      const payload = await response.json() as { data?: ExpoTicket[] };
      tickets = payload.data ?? [];
    } catch (error) {
      console.error('Expo push 요청 오류', error);
      for (const owner of owners) {
        if (!succeeded.has(owner.rowId)) {
          failures.set(owner.rowId, 'Expo 서버에 연결하지 못했어요');
        }
      }
      continue;
    }

    owners.forEach((owner, index) => {
      const ticket = tickets[index];
      if (ticket?.status === 'ok') {
        succeeded.add(owner.rowId);
        failures.delete(owner.rowId);
        return;
      }

      // 앱을 지운 기기의 토큰은 계속 실패하므로 정리한다.
      if (ticket?.details?.error === 'DeviceNotRegistered') {
        deadTokens.add(owner.token);
      }
      if (!succeeded.has(owner.rowId)) {
        failures.set(owner.rowId, ticket?.message ?? '알 수 없는 오류');
      }
    });
  }

  // 푸시를 켜지 않은 사용자는 계속 pending 으로 남으면 큐가 무한히 쌓인다.
  for (const rowId of noTokenRowIds) {
    failures.set(rowId, '등록된 푸시 토큰이 없어요');
  }

  if (succeeded.size > 0) {
    const { error } = await supabase
      .from('notification_queue')
      .update({ status: 'sent', sent_at: new Date().toISOString(), error: null })
      .in('id', [...succeeded]);
    if (error) console.error('sent 표시 실패', error);
  }

  // 사유가 제각각이라 한 번에 못 묶는다. 같은 사유끼리만 모아서 갱신한다.
  const byReason = new Map<string, number[]>();
  for (const [rowId, reason] of failures) {
    const list = byReason.get(reason) ?? [];
    list.push(rowId);
    byReason.set(reason, list);
  }
  for (const [reason, rowIds] of byReason) {
    const { error } = await supabase
      .from('notification_queue')
      .update({ status: 'failed', error: reason })
      .in('id', rowIds);
    if (error) console.error('failed 표시 실패', error);
  }

  if (deadTokens.size > 0) {
    const { error } = await supabase
      .from('push_tokens')
      .delete()
      .in('token', [...deadTokens]);
    if (error) console.error('죽은 토큰 정리 실패', error);
  }

  return jsonResponse({
    processed: pending.length,
    sent: succeeded.size,
    failed: failures.size,
    removedTokens: deadTokens.size,
  });
});
