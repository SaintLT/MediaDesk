-- MediaDesk — 0007: keep trigger-only SECURITY DEFINER functions off the API.
revoke all on function public.current_department_id() from public, anon;
revoke all on function public.is_department_admin(uuid) from public, anon;
revoke all on function public.can_view_ticket(uuid) from public, anon;

grant execute on function public.current_department_id() to authenticated;
grant execute on function public.is_department_admin(uuid) to authenticated;
grant execute on function public.can_view_ticket(uuid) to authenticated;

revoke all on function public.profiles_department_scope_guard() from public, anon, authenticated;
revoke all on function public.ticket_category_department_guard() from public, anon, authenticated;
revoke all on function public.tickets_department_guard() from public, anon, authenticated;

create index if not exists ticket_notification_logs_department_idx
  on public.ticket_notification_logs(service_department_id, created_at desc);

-- Avoid re-evaluating helper calls for every row in the affected policies.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
for select to authenticated
using (
  id = (select auth.uid())
  or (
    (select public.is_admin())
    and (
      department_id = (select public.current_department_id())
      or exists (
        select 1 from public.tickets t
        where t.service_department_id = (select public.current_department_id())
          and (t.requester_id = profiles.id or t.assigned_to = profiles.id)
      )
    )
  )
);

drop policy if exists tickets_select on public.tickets;
create policy tickets_select on public.tickets
for select to authenticated
using (
  (select public.auth_role()) is not null
  and (
    requester_id = (select auth.uid())
    or assigned_to = (select auth.uid())
    or (select public.is_department_admin(service_department_id))
  )
);

drop policy if exists tickets_update on public.tickets;
create policy tickets_update on public.tickets
for update to authenticated
using ((select public.can_view_ticket(id)))
with check ((select public.can_view_ticket(id)));
