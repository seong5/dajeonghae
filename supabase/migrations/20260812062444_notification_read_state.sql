-- 알림함(app/notifications.tsx)에서 쓸 "읽음" 상태.
-- 기존 status 는 '발송' 상태(pending|sent|failed)라 읽음 여부를 담을 수 없다.
alter table public.notification_queue
  add column if not exists read_at timestamptz;

comment on column public.notification_queue.read_at is
  '사용자가 알림함에서 읽은 시각. NULL 이면 안 읽음. 발송 상태(status)와는 별개다.';

-- 알림함 기본 질의(내 알림 최신순)와 안 읽음 개수 계산이 함께 쓴다.
create index if not exists notification_queue_user_recent_idx
  on public.notification_queue (user_id, created_at desc);

-- 지금까지 select 정책만 있어서 읽음 표시를 할 수 없었다.
drop policy if exists "notification_queue: 본인 것만 읽음 표시" on public.notification_queue;
create policy "notification_queue: 본인 것만 읽음 표시"
  on public.notification_queue for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- RLS 는 행 단위라 "read_at 만 고치게" 를 강제하지 못한다.
-- 컬럼 권한으로 좁히지 않으면 본인 행의 status·body 까지 바꿀 수 있다.
-- (예: pending → sent 로 바꿔 자기 푸시를 삼키는 것)
-- service_role 은 그대로 둔다 — dispatch-notifications 가 sent/failed 를 찍어야 한다.
revoke update on public.notification_queue from anon, authenticated;
grant update (read_at) on public.notification_queue to authenticated;
