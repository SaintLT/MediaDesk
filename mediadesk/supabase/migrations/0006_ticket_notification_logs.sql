-- MediaDesk — 0006: private delivery log for ticket email notifications.
create table if not exists public.ticket_notification_logs (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.tickets(id) on delete cascade,
  service_department_id uuid not null references public.departments(id),
  recipient_email text not null,
  delivery_status text not null check (delivery_status in ('sent', 'failed')),
  provider_message_id text,
  error_message text,
  created_at timestamptz not null default now()
);

create index if not exists ticket_notification_logs_ticket_idx
  on public.ticket_notification_logs(ticket_id, created_at desc);

alter table public.ticket_notification_logs enable row level security;
revoke all on public.ticket_notification_logs from anon, authenticated;
grant all on public.ticket_notification_logs to service_role;
